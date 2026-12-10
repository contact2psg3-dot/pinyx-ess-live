const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
const three = (n: number) => [n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred` : '', two(n % 100)].filter(Boolean).join(' ');
/** Indian-system rupee words, e.g. 26000 -> "Twenty Six Thousand Only". */
export function rupeesInWords(value: number): string {
  let n = Math.round(Math.abs(Number(value) || 0));
  if (!n) return 'Zero Only';
  const parts: string[] = [];
  for (const [div, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as const) {
    const q = Math.floor(n / div);
    if (q) { parts.push(`${q >= 100 ? rupeesInWords(q).replace(/ Only$/, '') : two(q)} ${name}`); n %= div; }
  }
  if (n) parts.push(three(n));
  return `${parts.join(' ')} Only`;
}
