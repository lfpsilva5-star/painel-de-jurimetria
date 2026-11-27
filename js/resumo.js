"use strict";
/* Resumo extrativo do inteiro teor, sem IA: ementa, resultado e frases centrais copiadas literalmente do texto.
   Método: seções pelos títulos usuais; frases pontuadas por centralidade (TF-IDF com cosseno, à moda do TextRank),
   semelhança com a ementa, presença dos termos de busca e marcadores de conclusão; redundância evitada por MMR.
   O resultado é determinístico: o mesmo texto gera sempre o mesmo resumo. */
const RS_PARE=new Set(("a o e as os de da do das dos em no na nos nas um uma uns umas por pelo pela pelos pelas para pra com sem sob sobre entre ate apos ante "+
  "que se nao ja mais muito pouco como quando onde porque pois porem mas ou nem tambem so isso isto esse essa esses essas este esta estes estas aquele aquela aqueles aquelas "+
  "ao aos sua seu suas seus lhe lhes ele ela eles elas eu nos voce foi ser sao era estar esta estao tem ter tinha havia ha houve sido sendo pode podem deve devem "+
  "qual quais cujo cuja todo toda todos todas outro outra outros outras mesmo mesma assim tal tais seja sejam fl fls art arts inc lei nº n autos").split(" "));
const RS_ABREV=/(?:^|[\s(])(?:art|arts|inc|incs|al|n|nº|no|nos|fl|fls|p|pp|pág|min|rel|des|desa|dr|dra|sr|sra|exmo|exma|cf|ex|ed|vol|v|vs|obs|ag|agrg|resp|re|hc|rhc|ap|apcrim|proc|cód|cod|séc|tit|par|cap|[a-zà-ú])$/iu;
const RS_DEC=/\b(?:d[aá]r?|dou|deu|dao|d[aã]o|deram|negar?|nego|negou|negaram)\s+(?:parcial\s+|integral\s+)?provimento|\b(?:des|im|nao\s+)?provid[oa]s?\b|\bdesprov|\bimprov|\babsolv|\bcondeno|\bcondenar|\bconced|\bdeneg|\bjulg\w*\s+(?:im|parcialmente\s+)?procedente|\bnao\s+conhe|\bconhe(?:co|ceram|ceu|cer|cido)|\brejeit|\bacolh|\bmant(?:enho|em|er|ida|ido)|\breform|\bextin|\banul|\btranc|\bhomolog|\b(?:in)?defir|\b(?:in)?defer(?:e|ido|ida|imento)\b|\brevog(?:o|ar|ada|ado)\b|\bcass(?:o|ar|ada)|\bdeclar(?:o|ar)\b/u;
const RS_CONC=/^(?:assim|portanto|logo|desse modo|dessa forma|deste modo|destarte|ante o exposto|diante do exposto|pelo exposto|em razao disso|por isso|por essas razoes|conclui-se|verifica-se|entendo|o pedido|a pretensao|o recurso|a tese)\b/u;
const rsRadical=w=>w.length>6?w.slice(0,6):w;
function rsTokens(s){return (normTxt(s).match(/[a-z]{3,}/g)||[]).filter(w=>!RS_PARE.has(w)).map(rsRadical)}
/* frases com posição no texto original; quebra em ponto final, exclamação, interrogação e quebra de parágrafo */
function rsFrases(t,a=0,z=t.length){
  const F=[];let ini=a;
  const fecha=fim=>{const bruto=t.slice(ini,fim);const s=bruto.trim();if(s){const off=ini+bruto.indexOf(s);F.push({s,a:off,z:off+s.length})}ini=fim};
  for(let i=a;i<z;i++){const ch=t[i];
    if(ch==="\n"&&(t[i+1]==="\n"||/^\s*\n/.test(t.slice(i+1,i+4)))){fecha(i);continue}
    if(".!?".includes(ch)){
      const prox=t.slice(i+1,i+4);if(!/^["”’)]*\s/.test(prox)&&i+1<z)continue;
      if(ch==="."&&RS_ABREV.test(t.slice(Math.max(a,i-8),i)))continue;
      const dep=t.slice(i+1).match(/^["”’)]*\s+(\S)/);if(dep&&/[a-zà-ú0-9]/.test(dep[1]))continue;
      let k=i+1;while(k<z&&/["”’)]/.test(t[k]))k++;fecha(k)}}
  fecha(z);
  return F.map(f=>({...f,s:f.s.replace(/\s+/g," ")}));
}
/* seções a partir dos títulos usuais (EMENTA, ACÓRDÃO, RELATÓRIO, VOTO, DISPOSITIVO…) */
function rsSecoes(t){
  const nomeSec=h=>{let x=semAcento(h.trim()).toLowerCase();if(/^(\S )+\S(\s|$)/.test(x))x=x.replace(/(\S) (?=\S( |$))/g,"$1");return x.split(/[^a-z]/)[0]};
  const H=[...t.matchAll(SECOES)].map(m=>({nome:nomeSec(m[0]),a:m.index,c:m.index+m[0].length}));
  return H.map((h,i)=>({nome:h.nome.replace(/s$/,""),a:h.c,z:i<H.length-1?H[i+1].a:t.length,ini:h.a}));
}
function rsVetores(F){
  const df=new Map();const T=F.map(f=>{const tk=rsTokens(f.s);new Set(tk).forEach(w=>df.set(w,(df.get(w)||0)+1));return tk});
  const N=F.length;
  return T.map(tk=>{const v=new Map();tk.forEach(w=>v.set(w,(v.get(w)||0)+1));let n=0;
    for(const [w,f] of v){const x=(1+Math.log(f))*Math.log(1+N/df.get(w));v.set(w,x);n+=x*x}
    n=Math.sqrt(n)||1;for(const [w,x] of v)v.set(w,x/n);return v});
}
const rsCos=(u,v)=>{if(u.size>v.size)[u,v]=[v,u];let s=0;for(const [w,x] of u){const y=v.get(w);if(y)s+=x*y}return s};
const RS_CACHE=new Map();
function resumoTexto(t,k){
  if(!t||!t.trim())return null;
  const chave=t.length+"|"+t.slice(0,80)+"|"+(k||"");if(RS_CACHE.has(chave))return RS_CACHE.get(chave);
  const secs=rsSecoes(t),sec=n=>secs.find(s=>s.nome===n);
  const em=sec("ementa"),ac=sec("acordao"),di=sec("dispositivo");
  const ementa=em?t.slice(em.a,em.z).trim().replace(/\s+/g," "):"";
  /* resultado: frase do acórdão com verbo decisório e dispositivo; sem essas seções, a última frase decisória do texto */
  const res=[];const comDec=(a,z)=>rsFrases(t,a,z).filter(f=>RS_DEC.test(normTxt(f.s)));
  if(ac){const f=comDec(ac.a,ac.z)[0];if(f)res.push(f)}
  if(di){const fs=rsFrases(t,di.a,di.z);const d=fs.filter(f=>RS_DEC.test(normTxt(f.s)));(d.length?d.slice(-2):fs.slice(0,1)).forEach(f=>res.push(f))}
  if(!res.length){const fs=comDec(Math.floor(t.length*0.6),t.length);if(fs.length)res.push(fs[fs.length-1])}
  /* frases candidatas: corpo da decisão, fora da ementa, do acórdão, do dispositivo e do cabeçalho */
  const fora=[em,ac,di].filter(Boolean);
  let corpo;if(secs.length){corpo=[];secs.filter(s=>!fora.includes(s)).forEach(s=>corpo.push(...rsFrases(t,s.a,s.z).map(f=>({...f,rel:s.nome==="relatorio"}))))}
  else corpo=rsFrases(t);
  const usados=new Set(res.map(f=>f.a));
  const F=corpo.filter(f=>{const n=f.s.split(" ").length;return n>=7&&n<=90&&!usados.has(f.a)&&/[a-zà-ú]/.test(f.s)&&f.s.replace(/[^A-ZÁ-Ú]/g,"").length<f.s.length*0.5});
  let frases=[];
  if(F.length){
    const V=rsVetores([...F,{s:ementa||" "}]),vE=V.pop();
    const C=new Map();V.forEach(v=>{for(const [w,x] of v)C.set(w,(C.get(w)||0)+x)});
    const rx=S.rx?.termos;
    const nota=F.map((f,i)=>{
      const cent=(rsCos(V[i],C)-1)/Math.max(1,F.length-1);
      const emS=ementa?rsCos(V[i],vE):0;
      const norm=normTxt(f.s);
      let termo=0;if(rx){rx.lastIndex=0;termo=rx.test(f.s)?1:0;rx.lastIndex=0}
      const conc=RS_CONC.test(norm)?1:0,dec=RS_DEC.test(norm)?1:0;
      const pos=i/Math.max(1,F.length-1);
      return cent*1.0+emS*0.8+termo*0.15+conc*0.15+dec*0.1+(pos>0.5?0.05:0)-(f.rel?0.05:0)});
    const n=k||Math.max(2,Math.min(5,Math.round(Math.sqrt(F.length))));
    const sel=[];const ord=F.map((_,i)=>i).sort((x,y)=>nota[y]-nota[x]);
    while(sel.length<n&&ord.length){
      let mi=-1,mv=-Infinity;
      for(const i of ord){const red=sel.length?Math.max(...sel.map(j=>rsCos(V[i],V[j]))):0;const v=nota[i]-0.6*red;if(v>mv){mv=v;mi=i}}
      ord.splice(ord.indexOf(mi),1);if(sel.some(j=>rsCos(V[mi],V[j])>0.6))continue;sel.push(mi)}
    frases=sel.sort((x,y)=>x-y).map(i=>F[i]);
  }
  const r={ementa,ementaA:em?em.a:-1,resultado:res,frases,nFrases:F.length,secoes:secs.map(s=>s.nome)};
  if(RS_CACHE.size>300)RS_CACHE.clear();RS_CACHE.set(chave,r);
  return r;
}

/* caixa de resumo na aba Texto da leitura */
function htmlResumo(c,t){
  const R=resumoTexto(t);if(!R)return "";
  const aberto=lsGet("painel-resumo",true);
  const longa=R.ementa.length>600;
  const ir=f=>`<button class="rs-f" data-rs="${f.a}:${f.z}" title="Mostrar no texto">${realca(f.s)}</button>`;
  return `<details class="resumo" id="resumo"${aberto?" open":""}><summary><span class="rot">Resumo</span><span class="mini">frases copiadas do texto, sem IA</span></summary>
    ${R.ementa?`<div class="rs-b"><span class="rot">Ementa</span><p class="rs-em${longa?" curta":""}" id="rs-em">${realca(R.ementa)}</p>${longa?`<button class="btn sut" id="rs-em-b">Ementa inteira</button>`:""}</div>`:""}
    ${R.resultado.length?`<div class="rs-b"><span class="rot">Resultado</span>${R.resultado.map(ir).join("")}</div>`:""}
    ${R.frases.length?`<div class="rs-b"><span class="rot">Frases centrais da fundamentação</span>${R.frases.map(ir).join("")}</div>`:""}
    ${!R.ementa&&!R.resultado.length&&!R.frases.length?`<p class="mini">O texto é curto demais para resumir.</p>`:""}
    <p class="mini rs-nota">${R.frases.length?`${nfmt(R.frases.length)} de ${nfmt(R.nFrases)} frases, escolhidas pela centralidade no texto (TF-IDF e cosseno), pela semelhança com a ementa e pelos termos de busca. `:""}Clique numa frase para vê-la no texto.</p></details>`;
}
function ligaResumo(c,t){
  const box=$("#resumo");if(!box)return;
  box.addEventListener("toggle",()=>lsSet("painel-resumo",box.open));
  $("#rs-em-b")?.addEventListener("click",e=>{const p=$("#rs-em");p.classList.toggle("curta");e.target.textContent=p.classList.contains("curta")?"Ementa inteira":"Recolher a ementa"});
  box.addEventListener("click",e=>{const b=e.target.closest("[data-rs]");if(!b)return;const [a,z]=b.dataset.rs.split(":").map(Number);
    S.rsAlvo={id:c.id,a,z};const f=$("#folha");if(!f)return;f.innerHTML=montaTexto(t,c);f.querySelector(".rs")?.scrollIntoView({block:"center",behavior:"smooth"})});
}
