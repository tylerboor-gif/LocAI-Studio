import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { KeepAlive } from '../../src/components/CrashGuard';
import { GenerationShell } from '../../src/components/GenerationShell';
import { ResultPanel } from '../../src/components/ResultPanel';
import { ResultStage } from '../../src/components/ResultStage';
import { PdfOriginalView } from '../../src/components/PdfOriginalView';
import { createZip } from '../../src/utils/zip';
import { DocxOriginalView } from '../../src/components/DocxOriginalView';

function pdfFixture() {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const n of [1, 2]) { const stream = `BT /F1 24 Tf 30 300 Td (Fixture page ${n}) Tj ET`; objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`); }
  let text = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((o, i) => { offsets.push(text.length); text += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = text.length; text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  text += offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([text], { type: 'application/pdf' });
}
const pdf = pdfFixture();
const enc = new TextEncoder();
const docx = createZip([
 { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
 { name: '_rels/.rels', data: enc.encode('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
 { name: 'word/document.xml', data: enc.encode('<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DOCX original fixture preserved</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>') },
]);
function Fixture() {
 const [provider, setProvider] = useState('xai'); const [shape, setShape] = useState('tall'); const [rail, setRail] = useState(true);
 const page = provider === 'xai' ? 'text-to-image' : `${provider}-image`;
 const src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${shape === 'small' ? 160 : 500}" height="${shape === 'small' ? 100 : 2200}"><rect width="100%" height="100%" fill="#4f7cff"/><text y="30">Top</text><text y="${shape === 'small' ? 95 : 2180}">Bottom</text></svg>`);
 return <div className="app-shell" data-space={provider} data-page={page} data-rail={rail ? 'on' : 'off'}>
   <header className="topbar"><label>Fixture <select aria-label="Fixture provider" value={provider} onChange={e => setProvider(e.target.value)}>{['xai','zai','alibaba','pdf','docx'].map(p => <option key={p}>{p}</option>)}</select></label><label>Size <select aria-label="Result size" value={shape} onChange={e => setShape(e.target.value)}><option>tall</option><option>small</option></select></label><button onClick={() => setRail(x => !x)}>Toggle rail</button><button onClick={() => document.querySelector('.main-content')?.scrollTo({top: 100000})}>Reveal result end</button></header>
   <aside className="sidebar">Synthetic fixtures only<br/>No credentials or provider calls</aside>
   <main className="main-content"><div className="studio-pagehead">{provider} · production components / synthetic data</div>
    {['xai','zai','alibaba'].includes(provider) ? <KeepAlive key={page} where={page} show asFlex={provider === 'xai'} fill={provider !== 'xai'}><GenerationShell result={<ResultPanel hasResults bounded={provider !== 'xai'}><ResultStage resultId="fixture" urls={[src]} prompt="fixture" baseName="fixture" metadata={{}} autoDownloadSingle={false}/></ResultPanel>} commandBar={<div style={{height:100,background:'var(--bg3)',padding:15}}>Synthetic composer · no generate action</div>}/></KeepAlive> : provider === 'pdf' ? <PdfOriginalView blob={pdf} title="Two page fixture"/> : <DocxOriginalView blob={docx} title="DOCX fixture"/>}
   </main>{rail && <aside className="right-panel">Synthetic settings rail</aside>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
