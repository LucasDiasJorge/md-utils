/** Documentos difíceis e outros ao acaso (sempre os mesmos, para uma falha se repetir). */
const DIFICEIS = [
  "",
  "\n",
  "a",
  "a\n\n\n",
  "\n\n# T\n",
  "| solta",
  "| a\ntexto",
  "  - a\n  - b\n    - c\n",
  "- a\n  - b\n    1. c\n    2. d\n- e\n",
  "1. a\n1. b\n",
  "3) a\n4) b\n",
  "```js\nx\n\n```\n",
  "```\nsem fim\n- a",
  "* a\n* b\n+ c",
  "- \n-\n- [ ]\n- [x] a\n",
  "## \n##\n",
  "<!-- a\nb\n\nc --> \n- x <!-- y --> z\n",
  "<!-- sem fim",
  "a\r\nb\r\n\r\n- c\r\n",
  "> a\n> - b\n>\n> c\n",
  "|a|b|\n|:--|--:|\n|1\\|2|`x|`|\n\n---\n***\n",
  "a **b _c_ d** `e` [f](g) *h* _i_ nome_da_var **/*.sql migrations/**, db/** 2*3*4\n",
  "- a\n  ```\n  x\n\n  y\n  ```\n- b\n",
  "CA-01: a\nCA-02: b\n",
  "\ttab\n\t- a\n",
  "- a\n\n  b\n\n- c",
  "a  \nb\\\n",
  "#titulo\n####### x\n##### cinco\n",
];
const LINHAS = [
  "- a",
  "  - b",
  "1. x",
  "",
  "",
  "# T",
  "## S",
  "| a | b |",
  "|---|---|",
  "```",
  "texto *i* **n**",
  "> q",
  "<!-- c -->",
  "<!--",
  "-->",
  "   x",
  "- [ ] p",
  "- [x]",
  "---",
  "*",
  "_a_",
  "    fundo",
  "- CA-01: ",
  "\t- t",
  "2) z",
];

/** Números ao acaso, mas repetíveis. */
export function sorteio(semente) {
  let s = semente;
  return (n) => (s = (s * 1103515245 + 12345) & 0x7fffffff) % n;
}

export function documentos(quantos) {
  const sortear = sorteio(7);
  return [
    ...DIFICEIS,
    ...Array.from({ length: quantos }, () => Array.from({ length: 1 + sortear(12) }, () => LINHAS[sortear(LINHAS.length)]).join("\n")),
  ];
}

export const CHEIO = `# Login com Google

## Objetivo
Entrar na loja com a conta Google, sem criar senha.

## Critérios de aceite
- CA-01: Dado um usuário novo, quando entra com o Google, então a conta é criada
- CA-02: Dado um erro do Google, quando volta para \`/login\`, então vê **"Não deu para entrar"**
- CA-03: 

## Perguntas em aberto
- [ ] Qual escopo do OAuth?
- [x] Precisa de 2FA? → não

## Plano
### Abordagem
1. Reusar \`auth/sessao.py\`
2. Guardar só o *id* do Google
   - nunca o token

### Arquivos

| Arquivo | Mudança |
|---|---|
| \`auth/google.py\` | Rota de callback |
| \`tests/test_login.py\` | Um teste por critério |

\`\`\`bash
pytest tests/test_login.py
\`\`\`

> Cuidado com a sessão antiga.
`;
