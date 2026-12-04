// Recusa de e-mails descartáveis (os que duram 10 minutos) no /api/entrar.
// A lista vem de src/data/emails-descartaveis.json (disposable-email-domains, CC0 1.0), gerada por
// npm run atualizar-descartaveis.

import lista from '../src/data/emails-descartaveis.json' with { type: 'json' };

// Montado na primeira consulta e reaproveitado enquanto o isolate viver: as outras rotas não pagam por ele
let dominios: Set<string> | undefined;

// true quando o domínio do e-mail (depois do último @) ou algum domínio-pai está na lista:
// a.b.mailinator.com confere a.b.mailinator.com, b.mailinator.com e mailinator.com.
// Compara rótulos inteiros: naomailinator.com não cai pela regra de mailinator.com.
export function eDescartavel(email: string): boolean {
  const arroba = email.lastIndexOf('@');
  if (arroba < 0) return false;
  let dominio = email.slice(arroba + 1).trim().toLowerCase().replace(/\.$/, '');
  if (!dominio) return false;

  dominios ??= new Set(lista.dominios);
  for (;;) {
    if (dominios.has(dominio)) return true;
    const ponto = dominio.indexOf('.');
    if (ponto < 0) return false;
    dominio = dominio.slice(ponto + 1);
  }
}
