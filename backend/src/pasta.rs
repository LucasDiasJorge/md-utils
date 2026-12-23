//! Os `.md` de uma pasta: listar, ler e salvar sem sair dela e sem perder nada.

use std::fs::{self, File, OpenOptions};
use std::hash::{DefaultHasher, Hasher};
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;

use crate::Erro;

/// Um documento lido.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Documento {
    /// A partir da pasta, sempre com `/`: `docs/guia.md`.
    pub caminho: String,
    pub texto: String,
    /// A marca deste conteúdo. Devolva-a em [`Pasta::salvar`] para não escrever
    /// por cima de uma mudança feita por outro programa.
    pub versao: String,
}

/// Uma pasta com documentos. Nenhum caminho consegue sair dela.
#[derive(Debug)]
pub struct Pasta {
    raiz: PathBuf,
    /// Conferir a versão e gravar são um passo só, mesmo com pedidos ao mesmo tempo.
    gravando: Mutex<()>,
}

/// Pastas que não têm documentos de quem usa. As que começam com `.` também ficam de fora.
const IGNORADAS: [&str; 4] = ["node_modules", "target", "dist", "build"];

impl Pasta {
    pub fn abrir(raiz: impl AsRef<Path>) -> Result<Self, Erro> {
        let raiz = raiz.as_ref();
        let inteira = raiz
            .canonicalize()
            .map_err(|_| Erro::NaoExiste(raiz.display().to_string()))?;
        if !inteira.is_dir() {
            return Err(Erro::NaoExiste(raiz.display().to_string()));
        }
        Ok(Self {
            raiz: inteira,
            gravando: Mutex::new(()),
        })
    }

    pub fn raiz(&self) -> &Path {
        &self.raiz
    }

    /// Os caminhos de todos os `.md`, em ordem alfabética. Não segue links para outras pastas.
    pub fn listar(&self) -> Result<Vec<String>, Erro> {
        let mut achados = Vec::new();
        let mut fila = vec![(self.raiz.clone(), String::new())];
        while let Some((pasta, prefixo)) = fila.pop() {
            let itens = match fs::read_dir(&pasta) {
                Ok(itens) => itens,
                // Uma subpasta sem permissão não impede de ver as outras.
                Err(_) if !prefixo.is_empty() => continue,
                Err(e) => return Err(e.into()),
            };
            for item in itens.flatten() {
                // Um nome que não é texto não teria como voltar da tela.
                let Ok(nome) = item.file_name().into_string() else {
                    continue;
                };
                let Ok(tipo) = item.file_type() else { continue };
                if nome.starts_with('.') {
                    continue;
                }
                let caminho = format!("{prefixo}{nome}");
                if tipo.is_dir() {
                    if !IGNORADAS.contains(&nome.as_str()) {
                        fila.push((item.path(), format!("{caminho}/")));
                    }
                } else if tipo.is_file() && eh_markdown(Path::new(&nome)) {
                    achados.push(caminho);
                }
            }
        }
        achados.sort_by_cached_key(|c| c.to_lowercase());
        Ok(achados)
    }

    pub fn ler(&self, caminho: &str) -> Result<Documento, Erro> {
        let arquivo = self.existente(caminho)?;
        let texto = String::from_utf8(fs::read(arquivo)?)
            .map_err(|_| Erro::NaoEhTexto(caminho.to_string()))?;
        Ok(Documento {
            versao: versao_de(texto.as_bytes()),
            caminho: caminho.to_string(),
            texto,
        })
    }

    /// Cria um documento (e as pastas dele). Não escreve por cima de um que já existe.
    pub fn criar(&self, caminho: &str, texto: &str) -> Result<Documento, Erro> {
        let relativo = conferir(caminho)?;
        let _vez = self.gravando.lock().unwrap_or_else(|e| e.into_inner());

        // Uma pasta por vez: um link no meio do caminho não pode levar para fora.
        let mut pasta = self.raiz.clone();
        for parte in relativo.parent().into_iter().flat_map(Path::components) {
            pasta.push(parte);
            if let Err(e) = fs::create_dir(&pasta) {
                if e.kind() != io::ErrorKind::AlreadyExists {
                    return Err(e.into());
                }
            }
            pasta = pasta.canonicalize()?;
            if !pasta.starts_with(&self.raiz) {
                return Err(Erro::CaminhoInvalido(caminho.to_string()));
            }
        }
        let arquivo = pasta.join(relativo.file_name().unwrap_or_default());
        let mut novo = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(arquivo)
            .map_err(|e| match e.kind() {
                io::ErrorKind::AlreadyExists => Erro::JaExiste(caminho.to_string()),
                _ => e.into(),
            })?;
        novo.write_all(texto.as_bytes())?;
        novo.sync_all()?;
        Ok(Documento {
            caminho: caminho.to_string(),
            texto: texto.to_string(),
            versao: versao_de(texto.as_bytes()),
        })
    }

    /// Salva um documento que já existe e devolve a versão nova.
    ///
    /// Com `versao`, falha com [`Erro::Mudou`] se o arquivo não é mais o que foi
    /// lido. Com `None`, escreve por cima do que houver.
    pub fn salvar(&self, caminho: &str, texto: &str, versao: Option<&str>) -> Result<String, Erro> {
        let _vez = self.gravando.lock().unwrap_or_else(|e| e.into_inner());
        let arquivo = self.existente(caminho)?;
        let nova = versao_de(texto.as_bytes());
        let no_disco = versao_de(&fs::read(&arquivo)?);
        if no_disco == nova {
            return Ok(nova);
        }
        if versao.is_some_and(|v| v != no_disco) {
            return Err(Erro::Mudou(caminho.to_string()));
        }
        gravar(&arquivo, texto.as_bytes())?;
        Ok(nova)
    }

    /// O arquivo de verdade, com a certeza de que está dentro da pasta.
    fn existente(&self, caminho: &str) -> Result<PathBuf, Erro> {
        let relativo = conferir(caminho)?;
        let inteiro = self
            .raiz
            .join(relativo)
            .canonicalize()
            .map_err(|e| match e.kind() {
                io::ErrorKind::NotFound => Erro::NaoExiste(caminho.to_string()),
                _ => e.into(),
            })?;
        // `canonicalize` segue os links: um link para fora aparece aqui.
        if !inteiro.starts_with(&self.raiz) || !inteiro.is_file() || !eh_markdown(&inteiro) {
            return Err(Erro::CaminhoInvalido(caminho.to_string()));
        }
        Ok(inteiro)
    }
}

/// Só nomes simples separados por `/`, terminando em `.md`.
fn conferir(caminho: &str) -> Result<&Path, Erro> {
    let relativo = Path::new(caminho);
    let simples = relativo
        .components()
        .all(|c| matches!(c, Component::Normal(_)));
    // `:` e os outros não valem em nomes no Windows (e `a.md:b.md` seria outro fluxo do arquivo).
    let estranho = caminho
        .chars()
        .any(|c| c.is_control() || r#"\:*?"<>|"#.contains(c));
    if !simples || estranho || !eh_markdown(relativo) {
        return Err(Erro::CaminhoInvalido(caminho.to_string()));
    }
    Ok(relativo)
}

fn eh_markdown(caminho: &Path) -> bool {
    caminho
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
}

fn versao_de(conteudo: &[u8]) -> String {
    let mut soma = DefaultHasher::new();
    soma.write(conteudo);
    format!("{:x}-{:016x}", conteudo.len(), soma.finish())
}

/// Escreve ao lado e troca no fim: se faltar luz no meio, fica o arquivo antigo inteiro.
fn gravar(arquivo: &Path, conteudo: &[u8]) -> io::Result<()> {
    let nome = arquivo.file_name().unwrap_or_default().to_string_lossy();
    let ao_lado = arquivo.with_file_name(format!(".{nome}.{}.tmp", std::process::id()));
    let tentar = || {
        let mut f = File::create(&ao_lado)?;
        f.write_all(conteudo)?;
        f.set_permissions(fs::metadata(arquivo)?.permissions())?;
        f.sync_all()?;
        drop(f);
        fs::rename(&ao_lado, arquivo)
    };
    tentar().inspect_err(|_| {
        let _ = fs::remove_file(&ao_lado);
    })
}
