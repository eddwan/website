// Testes do eDescartavel (worker/descartaveis.ts), com node:test e a lista de verdade. Rodar: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eDescartavel } from './descartaveis.ts';

test('recusa um domínio descartável da lista', () => {
  assert.equal(eDescartavel('fulano@mailinator.com'), true);
});

test('recusa subdomínio de um domínio descartável', () => {
  assert.equal(eDescartavel('fulano@a.b.mailinator.com'), true);
});

test('não diferencia maiúsculas de minúsculas', () => {
  assert.equal(eDescartavel('Fulano@MAILINATOR.com'), true);
});

test('usa o domínio depois do último @', () => {
  assert.equal(eDescartavel('"a@gmail.com"@mailinator.com'), true);
  assert.equal(eDescartavel('"a@mailinator.com"@gmail.com'), false);
});

test('aceita gmail.com', () => {
  assert.equal(eDescartavel('fulano@gmail.com'), false);
});

// notmailinator.com, o exemplo óbvio, é ele mesmo um descartável da lista: daí naomailinator.com
test('domínio parecido mas diferente não cai pela regra do outro', () => {
  assert.equal(eDescartavel('fulano@naomailinator.com'), false);
  assert.equal(eDescartavel('fulano@mailinator.com.br'), false);
});

test('e-mail sem @ não é descartável', () => {
  assert.equal(eDescartavel('mailinator.com'), false);
  assert.equal(eDescartavel(''), false);
  assert.equal(eDescartavel('fulano@'), false);
});
