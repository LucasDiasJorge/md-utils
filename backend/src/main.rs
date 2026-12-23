//! `md-utils [pasta]`: abre o editor no navegador com os `.md` da pasta.

use std::process::{Command, ExitCode};

use md_utils::servidor::Servidor;
use md_utils::Pasta;

const AJUDA: &str = "\
Edita os .md de uma pasta no navegador.

Uso: md-utils [pasta] [--porta N] [--sem-abrir]

  pasta         A pasta com os documentos (padrão: a atual)
  --porta N     A porta (padrão: 4173, ou uma livre se ela estiver em uso)
  --sem-abrir   Só mostra o endereço, sem abrir o navegador";

fn main() -> ExitCode {
    match rodar() {
        Ok(()) => ExitCode::SUCCESS,
        Err(erro) => {
            eprintln!("{erro}");
            ExitCode::FAILURE
        }
    }
}

fn rodar() -> Result<(), String> {
    let mut pasta = None;
    let mut porta = None;
    let mut abrir = true;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "-h" | "--help" | "--ajuda" => {
                println!("{AJUDA}");
                return Ok(());
            }
            "--sem-abrir" => abrir = false,
            "--porta" => {
                let numero = args.next().and_then(|n| n.parse::<u16>().ok());
                porta = Some(numero.ok_or("--porta precisa de um número")?);
            }
            _ if arg.starts_with('-') => return Err(format!("Não conheço {arg}\n\n{AJUDA}")),
            _ if pasta.is_none() => pasta = Some(arg),
            _ => return Err(format!("Uma pasta por vez\n\n{AJUDA}")),
        }
    }

    let caminho = pasta.unwrap_or_else(|| ".".into());
    let abrir_em = |porta| -> Result<_, String> {
        let pasta = Pasta::abrir(&caminho).map_err(|e| e.to_string())?;
        Ok(Servidor::abrir(pasta, porta))
    };
    let servidor = match porta {
        Some(porta) => abrir_em(porta)?,
        None => match abrir_em(4173)? {
            Err(_) => abrir_em(0)?, // em uso: qualquer uma livre
            aberto => aberto,
        },
    }
    .map_err(|e| format!("Não consegui abrir a porta: {e}"))?;

    let url = servidor.url();
    println!("Editor em {url} (Ctrl+C fecha)");
    if abrir {
        abrir_navegador(&url);
    }
    servidor.atender();
    Ok(())
}

/// Se não der, o endereço já está no terminal.
fn abrir_navegador(url: &str) {
    let (programa, args): (&str, &[&str]) = if cfg!(windows) {
        ("cmd", &["/C", "start", url])
    } else if cfg!(target_os = "macos") {
        ("open", &[url])
    } else {
        ("xdg-open", &[url])
    };
    let _ = Command::new(programa).args(args).spawn();
}
