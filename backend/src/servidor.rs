//! O editor no navegador: um servidor só para este computador, com a página
//! (HTML, CSS e JS) dentro do próprio programa.
//!
//! | Pedido | O que faz |
//! |---|---|
//! | `GET /api/documentos` | A lista de caminhos e o nome da pasta |
//! | `GET /api/documento?caminho=a.md` | O texto e a versão |
//! | `POST /api/documento` `{caminho, texto}` | Cria |
//! | `PUT /api/documento` `{caminho, texto, versao}` | Salva |

use std::io::{self, Read};
use std::net::{Ipv4Addr, SocketAddr};

use serde::Deserialize;
use serde_json::{json, Value};
use tiny_http::{Header, Method, Request, Response, Server};

use crate::{Erro, Pasta};

/// Um `.md` maior do que isto não é aceito.
const MAXIMO: u64 = 10 * 1024 * 1024;

/// Os arquivos da página, como saem do `npm run build`.
macro_rules! pagina {
    ($($rota:literal => $arquivo:literal),* $(,)?) => {
        [$(($rota, $arquivo, include_str!(concat!("../../dist/", $arquivo)))),*]
    };
}
const PAGINA: [(&str, &str, &str); 11] = pagina![
    "/" => "app/index.html",
    "/app/app.css" => "app/app.css",
    "/app/app.js" => "app/app.js",
    "/estilo.css" => "estilo.css",
    "/index.js" => "index.js",
    "/dom.js" => "dom.js",
    "/editor.js" => "editor.js",
    "/editor-visual.js" => "editor-visual.js",
    "/markdown.js" => "markdown.js",
    "/markdown-escrever.js" => "markdown-escrever.js",
    "/textos.js" => "textos.js",
];

pub struct Servidor {
    http: Server,
    pasta: Pasta,
    endereco: SocketAddr,
}

#[derive(Deserialize)]
struct Pedido {
    caminho: String,
    texto: String,
    versao: Option<String>,
}

/// O que vai na resposta: o código HTTP e o JSON.
type Resultado = Result<Value, (u16, String)>;

impl Servidor {
    /// Abre em `127.0.0.1` (só este computador enxerga). Porta 0 escolhe uma livre.
    pub fn abrir(pasta: Pasta, porta: u16) -> io::Result<Self> {
        let http = Server::http((Ipv4Addr::LOCALHOST, porta)).map_err(io::Error::other)?;
        let endereco = http
            .server_addr()
            .to_ip()
            .ok_or_else(|| io::Error::other("sem endereço"))?;
        Ok(Self {
            http,
            pasta,
            endereco,
        })
    }

    pub fn url(&self) -> String {
        format!("http://{}", self.endereco)
    }

    /// Atende até o programa fechar.
    pub fn atender(&self) {
        for pedido in self.http.incoming_requests() {
            self.responder(pedido);
        }
    }

    fn responder(&self, mut pedido: Request) {
        let url = pedido.url().to_string();
        let (rota, busca) = url.split_once('?').unwrap_or((&url, ""));

        let resposta = if !self.eh_daqui(&pedido) {
            em_json(Err((403, "Pedido de outro site".into())))
        } else if let Some((_, arquivo, conteudo)) = PAGINA
            .iter()
            .find(|(r, ..)| *r == rota && *pedido.method() == Method::Get)
        {
            Response::from_string(*conteudo)
                .with_header(cabecalho("Content-Type", tipo_de(arquivo)))
        } else {
            em_json(self.api(&mut pedido, rota, busca))
        };
        // Quem pediu pode ter fechado a aba: não há a quem avisar.
        let _ = pedido.respond(
            resposta
                .with_header(cabecalho("Cache-Control", "no-store"))
                .with_header(cabecalho("X-Content-Type-Options", "nosniff"))
                .with_header(cabecalho(
                    "Content-Security-Policy",
                    "default-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
                )),
        );
    }

    /// Um site aberto no navegador não pode ler nem mudar os arquivos por aqui.
    fn eh_daqui(&self, pedido: &Request) -> bool {
        let valor = |nome: &'static str| {
            pedido
                .headers()
                .iter()
                .find(|h| h.field.equiv(nome))
                .map(|h| h.value.as_str())
        };
        let porta = self.endereco.port();
        let nossos = [format!("127.0.0.1:{porta}"), format!("localhost:{porta}")];
        // O `Host` barra um domínio de fora apontado para 127.0.0.1; a `Origin`, outra página.
        valor("Host").is_some_and(|h| nossos.iter().any(|n| n == h))
            && valor("Origin").is_none_or(|o| nossos.iter().any(|n| o == format!("http://{n}")))
    }

    fn api(&self, pedido: &mut Request, rota: &str, busca: &str) -> Resultado {
        let deu_errado = |e: Erro| (codigo_de(&e), e.to_string());
        match (pedido.method().clone(), rota) {
            (Method::Get, "/api/documentos") => {
                let nome = self.pasta.raiz().file_name().unwrap_or_default();
                let documentos = self.pasta.listar().map_err(deu_errado)?;
                Ok(json!({ "pasta": nome.to_string_lossy(), "documentos": documentos }))
            }
            (Method::Get, "/api/documento") => {
                let caminho = busca
                    .split('&')
                    .find_map(|p| p.strip_prefix("caminho="))
                    .and_then(decodificar)
                    .ok_or((400, "Falta o caminho".to_string()))?;
                Ok(json!(self.pasta.ler(&caminho).map_err(deu_errado)?))
            }
            (Method::Post, "/api/documento") => {
                let p = corpo(pedido)?;
                let criado = self.pasta.criar(&p.caminho, &p.texto).map_err(deu_errado)?;
                Ok(json!(criado))
            }
            (Method::Put, "/api/documento") => {
                let p = corpo(pedido)?;
                let versao = self
                    .pasta
                    .salvar(&p.caminho, &p.texto, p.versao.as_deref())
                    .map_err(deu_errado)?;
                Ok(json!({ "versao": versao }))
            }
            _ => Err((404, "Não existe".into())),
        }
    }
}

fn corpo(pedido: &mut Request) -> Result<Pedido, (u16, String)> {
    let mut texto = String::new();
    pedido
        .as_reader()
        .take(MAXIMO + 1)
        .read_to_string(&mut texto)
        .map_err(|e| (400, e.to_string()))?;
    if texto.len() as u64 > MAXIMO {
        return Err((413, "Documento grande demais".into()));
    }
    serde_json::from_str(&texto).map_err(|e| (400, format!("Pedido inválido: {e}")))
}

fn codigo_de(erro: &Erro) -> u16 {
    match erro {
        Erro::CaminhoInvalido(_) => 400,
        Erro::NaoExiste(_) => 404,
        Erro::JaExiste(_) | Erro::Mudou(_) => 409,
        Erro::NaoEhTexto(_) => 415,
        Erro::Disco(_) => 500,
    }
}

fn em_json(resultado: Resultado) -> Response<io::Cursor<Vec<u8>>> {
    let (codigo, valor) = match resultado {
        Ok(valor) => (200, valor),
        Err((codigo, erro)) => (codigo, json!({ "erro": erro })),
    };
    Response::from_string(valor.to_string())
        .with_status_code(codigo)
        .with_header(cabecalho("Content-Type", "application/json"))
}

fn tipo_de(arquivo: &str) -> &'static str {
    match arquivo.rsplit('.').next() {
        Some("html") => "text/html; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        _ => "text/javascript; charset=utf-8",
    }
}

fn cabecalho(nome: &str, valor: &str) -> Header {
    Header::from_bytes(nome, valor).expect("cabeçalho fixo e válido")
}

/// `docs%2Fvis%C3%A3o.md` → `docs/visão.md`
fn decodificar(texto: &str) -> Option<String> {
    let mut saida = Vec::with_capacity(texto.len());
    let mut bytes = texto.bytes();
    while let Some(b) = bytes.next() {
        if b == b'%' {
            let alto = (bytes.next()? as char).to_digit(16)?;
            let baixo = (bytes.next()? as char).to_digit(16)?;
            saida.push((alto * 16 + baixo) as u8);
        } else {
            saida.push(b);
        }
    }
    String::from_utf8(saida).ok()
}
