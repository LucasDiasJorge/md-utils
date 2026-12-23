use std::fs;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::thread;

use md_utils::servidor::Servidor;
use md_utils::Pasta;
use tempfile::{tempdir, TempDir};

/// Sobe o servidor e devolve o `host:porta` dele.
fn subir() -> (TempDir, String) {
    let dir = tempdir().unwrap();
    fs::write(dir.path().join("visão geral.md"), "# Olá\n").unwrap();
    let servidor = Servidor::abrir(Pasta::abrir(dir.path()).unwrap(), 0).unwrap();
    let host = servidor.url().replace("http://", "");
    thread::spawn(move || servidor.atender());
    (dir, host)
}

fn pedir(host: &str, linha: &str, cabecalhos: &str, corpo: &str) -> (u16, String) {
    let mut conexao = TcpStream::connect(host).unwrap();
    write!(
        conexao,
        "{linha} HTTP/1.1\r\n{cabecalhos}Connection: close\r\nContent-Length: {}\r\n\r\n{corpo}",
        corpo.len()
    )
    .unwrap();
    let mut resposta = String::new();
    conexao.read_to_string(&mut resposta).unwrap();
    let codigo = resposta[9..12].parse().unwrap();
    (
        codigo,
        resposta.split_once("\r\n\r\n").unwrap().1.to_string(),
    )
}

#[test]
fn le_salva_e_avisa_o_conflito() {
    let (dir, host) = subir();
    let h = format!("Host: {host}\r\n");
    let (codigo, lista) = pedir(&host, "GET /api/documentos", &h, "");
    assert_eq!(codigo, 200);
    assert!(
        lista.contains(r#""documentos":["visão geral.md"]"#),
        "{lista}"
    );

    let (_, doc) = pedir(
        &host,
        "GET /api/documento?caminho=vis%C3%A3o%20geral.md",
        &h,
        "",
    );
    let doc: serde_json::Value = serde_json::from_str(&doc).unwrap();
    assert_eq!(doc["texto"], "# Olá\n");

    let salvar = serde_json::json!({ "caminho": "visão geral.md", "texto": "novo", "versao": doc["versao"] });
    assert_eq!(
        pedir(&host, "PUT /api/documento", &h, &salvar.to_string()).0,
        200
    );
    let outro = salvar.to_string().replace("novo", "outro");
    assert_eq!(pedir(&host, "PUT /api/documento", &h, &outro).0, 409);
    assert_eq!(
        fs::read_to_string(dir.path().join("visão geral.md")).unwrap(),
        "novo"
    );
    assert_eq!(
        pedir(&host, "GET /api/documento?caminho=..%2Fx.md", &h, "").0,
        400
    );
}

#[test]
fn outros_sites_nao_entram() {
    let (_dir, host) = subir();
    let porta = host.split_once(':').unwrap().1;
    let certo = format!("Host: {host}\r\n");
    for ruim in [
        String::new(),
        format!("Host: site.com:{porta}\r\n"),
        format!("{certo}Origin: https://site.com\r\n"),
        format!("{certo}Origin: null\r\n"),
    ] {
        assert_eq!(
            pedir(&host, "GET /api/documentos", &ruim, "").0,
            403,
            "{ruim}"
        );
        assert_eq!(pedir(&host, "GET /", &ruim, "").0, 403, "{ruim}");
    }
    let nosso = format!("Host: localhost:{porta}\r\nOrigin: http://localhost:{porta}\r\n");
    assert_eq!(pedir(&host, "GET /api/documentos", &nosso, "").0, 200);
}
