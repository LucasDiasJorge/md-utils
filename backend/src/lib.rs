//! O backend do md-utils: os `.md` de uma pasta, com segurança.
//!
//! - [`Pasta`]: lista, lê e salva. É o que se usa num app próprio (Tauri, axum…).
//! - [`servidor`]: o editor pronto no navegador, em cima da `Pasta`.

mod erro;
mod pasta;
#[cfg(feature = "servidor")]
pub mod servidor;

pub use erro::Erro;
pub use pasta::{Documento, Pasta};
