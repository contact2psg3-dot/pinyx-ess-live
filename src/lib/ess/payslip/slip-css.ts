// Exact salary-slip styles copied from Pinyx Payroll (styles.css), so ESS slips print identically.
export const SLIP_CSS = String.raw`:root { --slip-line: oklch(0.724 0 0); --slip-band: oklch(0.945 0.031 61); --slip-label: oklch(0.961 0 0); --slip-title: oklch(0.5 0.13 52); --slip-paper: oklch(1 0 0); --slip-ink: oklch(0 0 0); --slip-note: oklch(0.46 0 0); }
.payslip-std { width: 100%; max-width: 192.6mm; margin-inline: auto; background: var(--slip-paper); color: var(--slip-ink); border: 1.8pt solid var(--slip-ink); font-family: Arial, Helvetica, sans-serif; font-size: 8.28pt; line-height: 1.15; }
.payslip-std header { position: relative; display: flex; align-items: center; justify-content: center; min-height: 69.5pt; text-align: center; padding: 7pt 8pt; }
.payslip-std .payslip-account-logo { position: absolute; left: 6pt; top: 8pt; width: 98pt; height: 48pt; object-fit: contain; }
.payslip-std .payslip-company-heading { width: 100%; padding-inline: 106pt; }
.payslip-std-info td { white-space: nowrap; overflow: hidden; text-overflow: clip; }
.payslip-std header h2 { font-size: 14pt; font-weight: 700; line-height: 1.1; margin-bottom: 2pt; }
.payslip-std header p { font-family: Calibri, Carlito, Arial, sans-serif; font-size: 9.5pt; line-height: 1.25; max-width: 300pt; margin-inline: auto; overflow-wrap: break-word; }
.payslip-std header h3 { color: var(--slip-title); font-weight: 700; font-size: 10.08pt; margin-top: 2pt; line-height: 1.2; }
.payslip-std table { font-size: inherit; width: 100%; border-collapse: collapse; table-layout: fixed; }
.payslip-std .slip-col-label { width: 16.49%; } .payslip-std .slip-col-fixed { width: 24.16%; } .payslip-std .slip-col-earned { width: 11.72%; } .payslip-std .slip-col-deduction { width: 16.53%; } .payslip-std .slip-col-bank-label { width: 10.32%; } .payslip-std .slip-col-bank-value { width: 20.78%; } .payslip-std .slip-col-amount { width: 31.1%; }
.payslip-std th, .payslip-std td { border: .84pt solid var(--slip-line); height: 14.64pt; padding: 1pt 2pt; text-align: left; overflow-wrap: anywhere; }
.payslip-std-info th { background: var(--slip-label); padding-inline: 2pt; }
.payslip-std-info td { padding-inline: 2pt; }
.payslip-std th { font-weight: 700; }
.payslip-std .payslip-std-pay thead th { background: var(--slip-band); text-align: center; }
.payslip-std .n { text-align: right; } .payslip-std .c { text-align: center; }
.payslip-std .tot td { font-weight: 700; background: var(--slip-label); }
.payslip-std .tot td:nth-child(-n+3) { font-size: inherit; }
.payslip-std .net td { font-weight: 700; font-size: 10.08pt; background: var(--slip-band); padding-block: 0; }
.payslip-std .net td.c { font-size: 11.04pt; }
.payslip-std .words { background: var(--slip-band); border-bottom: .84pt solid var(--slip-ink); font-weight: 700; font-size: 10.08pt; line-height: 1.2; min-height: 14pt; padding: 1pt 0; }
.payslip-std .note { color: var(--slip-note); font-style: italic; font-size: 7.32pt; min-height: 40.5pt; padding: 17pt 0 8pt; }
@media print { .payslip-std { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
.salary-slip-batch { max-width: 190mm; margin-inline: auto; }
.salary-slip-sheet { break-inside: avoid; margin-bottom: 16px; }
@media print {
  .salary-slip-sheet { break-after: page; margin: 0; }
  .salary-slip-sheet:last-child { break-after: auto; }
  /* Dedicated print window: the page has no margin, so each sheet carries its own paper margin. */
  .salary-slip-print { margin: 0; background: var(--slip-paper); }
  .salary-slip-print .salary-slip-batch { max-width: none; margin: 0; }
  .salary-slip-print .salary-slip-sheet { padding: 19mm 6mm 0 11.35mm; }
}
@media (max-width: 600px) { .payslip-std header { min-height: 90pt; } .payslip-std .payslip-account-logo { width: 68pt; height: 44pt; left: 4pt; top: 8pt; } .payslip-std .payslip-company-heading { padding-inline: 76pt 4pt; } .payslip-std header h2 { font-size: 12pt; } }
@media screen { .salary-slip-print { margin: 0; padding: 16px; background: var(--slip-paper); } }
`;
