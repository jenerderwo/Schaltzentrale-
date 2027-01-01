import test from 'node:test';
import assert from 'node:assert/strict';
import { alsUnterlage, ausDatei, istUnterlagen, leseUnterlage, offeneUnterlagen, suchworte } from './unterlagen.js';
test('Datei, Link oder Notiz', () => {
  const l = t => { const e = leseUnterlage(t); return [e.art, e.name, e.url]; };
  assert.deepEqual(l('Busticket: https://drive.google.com/file/d/abc/view'), ['drive', 'Busticket', 'https://drive.google.com/file/d/abc/view']);
  assert.deepEqual(l('https://www.beispiel.de/b?x=1'), ['link', 'beispiel.de', 'https://www.beispiel.de/b?x=1']);
  assert.deepEqual(l('Ticket ist in der Bahn-App'), ['notiz', 'Ticket ist in der Bahn-App', '']);
  assert.deepEqual(l('javascript:alert(1)'), ['notiz', 'javascript:alert(1)', '']);
});
test('Eingabe wird eine Zeile, nie eine Überschrift', () => {
  assert.equal(alsUnterlage({ text: ' https://a.de/x ', name: 'Hotel:' }), 'Hotel: https://a.de/x');
  assert.equal(alsUnterlage({ text: 'Unser Hotel https://a.de/x' }), 'Unser Hotel: https://a.de/x');
  assert.equal(alsUnterlage({ text: 'Code 1234', name: 'Schlüsselfach' }), 'Schlüsselfach: Code 1234');
  assert.equal(alsUnterlage({ text: 'Mia:' }), 'Mia');
  assert.equal(alsUnterlage({ text: ' ' }), '');
  const d = ausDatei({ titel: 'Ticket 10:30 Uhr.pdf', url: 'https://drive.google.com/file/d/abc/view?usp=drivesdk' });
  assert.equal(alsUnterlage(d), 'Ticket 10 30 Uhr: https://drive.google.com/file/d/abc/view');
});
test('Entferntes erscheint nicht, Suchworte aus dem Ziel', () => {
  assert.deepEqual(offeneUnterlagen({ dinge: [{ text: 'a', da: true }, { text: 'b' }] }).map(x => x.name), ['b']);
  assert.deepEqual(offeneUnterlagen(undefined), []);
  assert.deepEqual(suchworte('Bad Öhring (03.08.)'), ['Bad', 'Öhring']);
  assert.ok(istUnterlagen('unterlagen') && !istUnterlagen('Unterlage für Zelt'));
});
