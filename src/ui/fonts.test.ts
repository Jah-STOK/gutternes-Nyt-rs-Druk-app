import { describe, expect, it } from 'vitest';
import page from '../../index.html?raw';
import fonts from '../fonts.css?raw';

describe('fonts', () => {
  it('the page never waits for another website before it shows', () => {
    expect(page).not.toMatch(/(?:href|src)="https?:\/\/(?!jah-stok)/);
  });
  it('ships both typefaces in the weights the design uses', () => {
    for (const [family, weight] of [['Fredoka', 500], ['Fredoka', 600], ['Fredoka', 700], ['Nunito', 400], ['Nunito', 700]]) {
      expect(fonts).toMatch(new RegExp(`font-family: '${family}';[^}]*font-weight: ${weight};`));
    }
    expect(fonts).not.toMatch(/https?:/);
  });
});
