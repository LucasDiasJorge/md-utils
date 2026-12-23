use std::fmt;
use std::io;

/// O que pode dar errado, com uma frase pronta para mostrar a quem usa.
#[derive(Debug)]
pub enum Erro {
    /// O caminho sai da pasta, não é um `.md` ou não faz sentido.
    CaminhoInvalido(String),
    NaoExiste(String),
    /// Já existe um documento com este nome.
    JaExiste(String),
    /// O arquivo mudou no disco depois de lido (outro programa, um `git pull`…).
    Mudou(String),
    /// O arquivo não está em UTF-8: salvar por cima estragaria os acentos.
    NaoEhTexto(String),
    Disco(io::Error),
}

impl fmt::Display for Erro {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Erro::CaminhoInvalido(c) => write!(f, "\"{c}\" não é um .md desta pasta"),
            Erro::NaoExiste(c) => write!(f, "\"{c}\" não existe"),
            Erro::JaExiste(c) => write!(f, "\"{c}\" já existe"),
            Erro::Mudou(c) => write!(f, "\"{c}\" mudou no disco depois de aberto"),
            Erro::NaoEhTexto(c) => write!(f, "\"{c}\" não está em UTF-8"),
            Erro::Disco(e) => write!(f, "Erro no disco: {e}"),
        }
    }
}

impl std::error::Error for Erro {}

impl From<io::Error> for Erro {
    fn from(e: io::Error) -> Self {
        Erro::Disco(e)
    }
}
