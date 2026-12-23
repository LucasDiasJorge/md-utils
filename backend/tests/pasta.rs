use std::fs;

use md_utils::{Erro, Pasta};
use tempfile::{tempdir, TempDir};

fn pasta(arquivos: &[(&str, &str)]) -> (TempDir, Pasta) {
    let dir = tempdir().unwrap();
    for (caminho, texto) in arquivos {
        let arquivo = dir.path().join(caminho);
        fs::create_dir_all(arquivo.parent().unwrap()).unwrap();
        fs::write(arquivo, texto).unwrap();
    }
    let pasta = Pasta::abrir(dir.path()).unwrap();
    (dir, pasta)
}

#[test]
fn lista_so_os_md_de_quem_usa() {
    let (_dir, p) = pasta(&[
        ("b.md", ""),
        ("A.MD", ""),
        ("docs/visão.markdown", ""),
        ("nota.txt", ""),
        (".git/x.md", ""),
        ("node_modules/y/README.md", ""),
    ]);
    assert_eq!(p.listar().unwrap(), ["A.MD", "b.md", "docs/visão.markdown"]);
}

#[test]
fn le_e_salva_sem_mexer_no_resto() {
    let texto = "\u{feff}# Olá\r\n\r\nção\n\n\n";
    let (dir, p) = pasta(&[("a.md", texto)]);
    let doc = p.ler("a.md").unwrap();
    assert_eq!(doc.texto, texto);
    let versao = p.salvar("a.md", "novo\r\n", Some(&doc.versao)).unwrap();
    assert_eq!(fs::read(dir.path().join("a.md")).unwrap(), b"novo\r\n");
    assert_eq!(p.ler("a.md").unwrap().versao, versao);
    // Não sobra nenhum arquivo temporário.
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn nao_escreve_por_cima_do_que_mudou_no_disco() {
    let (dir, p) = pasta(&[("a.md", "um")]);
    let doc = p.ler("a.md").unwrap();
    fs::write(dir.path().join("a.md"), "de outro programa").unwrap();
    let erro = p.salvar("a.md", "meu", Some(&doc.versao)).unwrap_err();
    assert!(matches!(erro, Erro::Mudou(_)));
    assert_eq!(p.ler("a.md").unwrap().texto, "de outro programa");
    p.salvar("a.md", "meu", None).unwrap();
    assert_eq!(p.ler("a.md").unwrap().texto, "meu");
}

#[test]
fn cria_com_pastas_e_nao_por_cima() {
    let (_dir, p) = pasta(&[("a.md", "um")]);
    assert_eq!(p.criar("docs/novo/b.md", "oi").unwrap().texto, "oi");
    assert_eq!(p.ler("docs/novo/b.md").unwrap().texto, "oi");
    assert!(matches!(p.criar("a.md", ""), Err(Erro::JaExiste(_))));
    assert!(matches!(
        p.salvar("c.md", "", None),
        Err(Erro::NaoExiste(_))
    ));
}

#[test]
fn nao_sai_da_pasta() {
    let (dir, p) = pasta(&[("dentro/a.md", "um"), ("fora.md", "segredo")]);
    let dentro = Pasta::abrir(dir.path().join("dentro")).unwrap();
    let inteiro = dir.path().join("fora.md").display().to_string();
    for ruim in [
        "../fora.md",
        "x/../../fora.md",
        "./a.md",
        "",
        "a.txt",
        "..",
        "/etc/a.md",
        "C:\\a.md",
        "a.md:b.md",
        "a\n.md",
        &inteiro,
    ] {
        assert!(
            matches!(dentro.ler(ruim), Err(Erro::CaminhoInvalido(_))),
            "{ruim}"
        );
        assert!(
            matches!(dentro.criar(ruim, ""), Err(Erro::CaminhoInvalido(_))),
            "{ruim}"
        );
        assert!(
            matches!(dentro.salvar(ruim, "", None), Err(Erro::CaminhoInvalido(_))),
            "{ruim}"
        );
    }
    assert_eq!(p.ler("fora.md").unwrap().texto, "segredo");
}

#[cfg(unix)]
#[test]
fn links_para_fora_nao_abrem() {
    use std::os::unix::fs::{symlink, PermissionsExt};
    let (fora, _) = pasta(&[("segredo.md", "x")]);
    let (dir, p) = pasta(&[("a.md", "um")]);
    symlink(fora.path().join("segredo.md"), dir.path().join("link.md")).unwrap();
    symlink(fora.path(), dir.path().join("atalho")).unwrap();
    assert_eq!(p.listar().unwrap(), ["a.md"]);
    assert!(matches!(p.ler("link.md"), Err(Erro::CaminhoInvalido(_))));
    assert!(matches!(
        p.salvar("atalho/segredo.md", "", None),
        Err(Erro::CaminhoInvalido(_))
    ));
    assert!(matches!(
        p.criar("atalho/novo.md", ""),
        Err(Erro::CaminhoInvalido(_))
    ));
    assert!(matches!(
        p.criar("atalho/sub/novo.md", ""),
        Err(Erro::CaminhoInvalido(_))
    ));
    assert_eq!(fs::read_dir(fora.path()).unwrap().count(), 1);

    // Salvar mantém as permissões do arquivo.
    let arquivo = dir.path().join("a.md");
    fs::set_permissions(&arquivo, fs::Permissions::from_mode(0o600)).unwrap();
    p.salvar("a.md", "dois", None).unwrap();
    assert_eq!(
        fs::metadata(&arquivo).unwrap().permissions().mode() & 0o777,
        0o600
    );
}

#[test]
fn nao_estraga_arquivo_que_nao_e_utf8() {
    let (dir, p) = pasta(&[]);
    fs::write(dir.path().join("latin.md"), b"a\xe7\xe3o").unwrap();
    assert!(matches!(p.ler("latin.md"), Err(Erro::NaoEhTexto(_))));
}
