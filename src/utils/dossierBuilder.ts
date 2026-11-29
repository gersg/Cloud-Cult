import JSZip from 'jszip';
import type {
  BudgetItem,
  CulturalEntity,
  DossierProject,
  EditalOpportunity,
} from '../shared/types';
import { calculateYearsFromDate, computeClientMatch, formatBRL, formatDateBR } from './matchClient';

export interface GeneratedDocFile {
  key: string;
  folder: string;
  shortLabel: string;
  title: string;
  content: string;
  csvContent?: string;
}

export function createDefaultDossierProject(entity: CulturalEntity): DossierProject {
  return {
    titulo: `Circuito Cultural Regional — ${entity.fantasia || entity.razao}`,
    periodo: 'Julho a Dezembro de 2027',
    local: `${entity.municipio}/${entity.uf} e Espaços Culturais Comunitários`,
    processo: 'PAE-2027-KONNEKTI-001',
    publico: '1.200 pessoas (acesso gratuito e contrapartida formativa)',
    justificativa: `O projeto promove a democratização do acesso à cultura regional em ${entity.municipio}/${entity.uf}, fortalecendo as linguagens de ${entity.categories.join(', ') || 'cultura regional'} com protagonismo de agentes locais e acessibilidade universal.`,
    metas: `Meta 01: Realizar 06 oficinas formativas gratuitas em ${entity.municipio}/${entity.uf} (180 certificados).\nMeta 02: Promover 02 dias de mostra cultural aberta para 1.000 espectadores.\nMeta 03: Entregar registros audiovisuais e relatório de execução conforme manual do edital.`,
    acessibilidade:
      'Intérpretes de Libras em 100% das oficinas e apresentações, audiodescrição, sinalização tátil e espaço físico acessível.',
  };
}

export function createDefaultBudget(): BudgetItem[] {
  return [
    {
      id: 1,
      categoria: '1. Pré-Produção',
      item: 'Coordenação Geral, Curadoria e Produção Executiva',
      solicitado: 20000,
      proprio: 5000,
      tipoExcecao: false,
    },
    {
      id: 2,
      categoria: '2. Produção / Execução',
      item: 'Cachês Artísticos e Oficineiros Regionais',
      solicitado: 45000,
      proprio: 5000,
      tipoExcecao: true,
    },
    {
      id: 3,
      categoria: '2. Produção / Execução',
      item: 'Locação de Palco, Sonorização e Iluminação',
      solicitado: 40000,
      proprio: 10000,
      tipoExcecao: false,
    },
    {
      id: 4,
      categoria: '3. Acessibilidade',
      item: 'Intérpretes de Libras, Audiodescrição e Rampas',
      solicitado: 15000,
      proprio: 0,
      tipoExcecao: false,
    },
    {
      id: 5,
      categoria: '4. Comunicação',
      item: 'Assessoria de Imprensa, Design Gráfico e Divulgação',
      solicitado: 18000,
      proprio: 5000,
      tipoExcecao: false,
    },
    {
      id: 6,
      categoria: '5. Custos Administrativos',
      item: 'Assessoria Contábil e Prestação de Contas',
      solicitado: 12000,
      proprio: 5000,
      tipoExcecao: false,
    },
  ];
}

export function generateAllDossierFiles(
  entity: CulturalEntity,
  edital: EditalOpportunity,
  project: DossierProject,
  budget: BudgetItem[]
): GeneratedDocFile[] {
  const isPJ = entity.natureza !== 'PF';
  const sumSol = budget.reduce((a, b) => a + Number(b.solicitado || 0), 0);
  const sumProp = budget.reduce((a, b) => a + Number(b.proprio || 0), 0);
  const sumTot = sumSol + sumProp;
  const pctContra = sumSol > 0 ? ((sumProp / sumSol) * 100).toFixed(1) : '0.0';

  const budgetRowsMd = budget
    .map((b) => {
      const tot = Number(b.solicitado) + Number(b.proprio);
      const cot = b.tipoExcecao
        ? 'Dispensado (Item 13.2)'
        : tot >= 500
          ? 'SIM (3 Cotações)'
          : 'Não (< R$ 500)';
      return `| ${b.categoria} | ${b.item} | ${formatBRL(b.solicitado)} | ${formatBRL(b.proprio)} | ${formatBRL(tot)} | ${cot} |`;
    })
    .join('\n');

  const budgetCsv =
    '\uFEFF' +
    [
      [
        'Categoria',
        'Item de Despesa (NF-e)',
        'Valor Solicitado (R$)',
        'Contrapartida (R$)',
        'Valor Total (R$)',
        'Exige 3 Cotacoes',
      ].join(';'),
      ...budget.map((b) => {
        const tot = Number(b.solicitado) + Number(b.proprio);
        const cot = b.tipoExcecao ? 'DISPENSADO_13_2' : tot >= 500 ? 'SIM_3_COTACOES' : 'NAO';
        return [
          `"${b.categoria}"`,
          `"${b.item}"`,
          Number(b.solicitado).toFixed(2),
          Number(b.proprio).toFixed(2),
          tot.toFixed(2),
          cot,
        ].join(';');
      }),
      [
        '"TOTAL GERAL"',
        '"ORCAMENTO CONSOLIDADO"',
        sumSol.toFixed(2),
        sumProp.toFixed(2),
        sumTot.toFixed(2),
        `"Contrapartida ${pctContra}%"`,
      ].join(';'),
    ].join('\n');

  return [
    {
      key: '01_Formulario_Inscricao_e_Plano_Trabalho.md',
      folder: '02_Projeto_e_Orcamento_Enquadrado',
      shortLabel: '01. Formulário & Plano',
      title: 'Formulário de Inscrição e Plano de Trabalho Enquadrado',
      content: `# FORMULÁRIO DE INSCRIÇÃO E PLANO DE TRABALHO TÉCNICO
**Plataforma:** Konnekti — Gestão de Editais Regionais
**Edital / Chamada:** ${edital.titulo}
**Órgão / Plataforma:** ${edital.orgao} (${edital.plataforma})
**Base Normativa:** ${edital.normativa}
**Link Oficial:** ${edital.url}

---

## 1. IDENTIFICAÇÃO DA ENTIDADE CULTURAL PROPONENTE
- **Razão Social / Nome:** ${entity.razao}
- **CNPJ / CPF:** ${entity.cnpj} (Fundação: ${formatDateBR(entity.fundacao)} · ${calculateYearsFromDate(entity.fundacao)} anos)
- **Inscrição Municipal (CIM):** ${entity.cim || '—'}
- **Domicílio Fiscal:** ${entity.endereco} — ${entity.municipio}/${entity.uf} (${entity.regiao})
- **Categorias Culturais:** ${entity.categories.join(', ')}
- **Representante Legal:** ${entity.repNome} (CPF: ${entity.repCpf} · RG: ${entity.repRg})
- **Mandato da Diretoria:** Vigente até ${formatDateBR(entity.repMandatoFim)}
- **Contatos:** ${entity.repTelefone} | ${entity.repEmail}

## 2. IDENTIFICAÇÃO DO PROJETO
- **Título do Projeto:** ${project.titulo}
- **Período de Execução:** ${project.periodo}
- **Local de Realização:** ${project.local}
- **Público Estimado:** ${project.publico}
- **Valor Solicitado:** ${formatBRL(sumSol)}
- **Contrapartida / Próprio:** ${formatBRL(sumProp)} (${pctContra}%)
- **Orçamento Global:** ${formatBRL(sumTot)}

## 3. OBJETO E JUSTIFICATIVA
${project.justificativa}

## 4. OBJETIVOS ESPECÍFICOS E METAS
${project.metas}

## 5. PLANO DE ACESSIBILIDADE INTEGRAL
${project.acessibilidade}

## 6. PORTFÓLIO E CAPACIDADE TÉCNICA
${entity.portfolio}`,
    },
    {
      key: '02_Planilha_Fisico_Financeira_Detalhada.md',
      folder: '02_Projeto_e_Orcamento_Enquadrado',
      shortLabel: '02. Planilha Orçamentária',
      title: 'Planilha Físico-Financeira Detalhada e Regras CGM',
      csvContent: budgetCsv,
      content: `# PLANILHA FÍSICO-FINANCEIRA ENQUADRADA
**Projeto:** ${project.titulo}
**Proponente:** ${entity.razao} (${entity.cnpj})
**Edital:** ${edital.titulo}

| Categoria / Etapa | Discriminação da Despesa (NF-e) | Solicitado (R$) | Próprio (R$) | Total (R$) | Pesquisa de Mercado |
| :--- | :--- | :---: | :---: | :---: | :---: |
${budgetRowsMd}
| **TOTAIS GERAIS** | **ORÇAMENTO CONSOLIDADO** | **${formatBRL(sumSol)}** | **${formatBRL(sumProp)}** | **${formatBRL(sumTot)}** | **Contrapartida: ${pctContra}%** |`,
    },
    {
      key: '03_Termo_de_Compromisso.md',
      folder: '03_Anexos_Submissao_e_Patrocinio',
      shortLabel: '03. Termo de Compromisso',
      title: `Termo de Compromisso (${isPJ ? 'Pessoa Jurídica' : 'Pessoa Física'})`,
      content: `# TERMO DE COMPROMISSO – ${isPJ ? 'PESSOA JURÍDICA' : 'PESSOA FÍSICA'}
**Edital:** ${edital.titulo}

Pelo presente instrumento, **${entity.razao}**, inscrito(a) no ${isPJ ? 'CNPJ' : 'CPF'} sob o nº **${entity.cnpj}**, com sede/domicílio em **${entity.endereco} — ${entity.municipio}/${entity.uf}**, ${isPJ ? `representado(a) por **${entity.repNome}**, ${entity.repCargo}, RG **${entity.repRg}** e CPF **${entity.repCpf}**,` : ''} proponente do projeto **"${project.titulo}"**, assume os compromissos de:

1. Executar integralmente o objeto aprovado durante **${project.periodo}** em **${project.local}**, no valor global de **${formatBRL(sumTot)}**.
2. Movimentar os recursos exclusivamente na conta específica (**${entity.banco || 'Conta vinculada ao projeto'}**).
3. Cumprir integralmente as medidas de acessibilidade e democratização do acesso previstas no plano de trabalho.
4. Apresentar Prestação de Contas dentro do prazo legal do edital com notas fiscais atestadas, cotações de mercado e relatórios de execução.

${entity.municipio}/${entity.uf}, _____ de _______________________ de ${new Date().getFullYear()}.

___________________________________________________________
**${entity.repNome}** · ${entity.repCargo} · ${entity.razao}`,
    },
    {
      key: '04_Declaracao_Nao_Impedimento.md',
      folder: '03_Anexos_Submissao_e_Patrocinio',
      shortLabel: '04. Declaração Ética',
      title: 'Declaração de Não Impedimento e Regularidade (MROSC / LC 240/24)',
      content: `# DECLARAÇÃO DE NÃO IMPEDIMENTO E REGULARIDADE ÉTICA
*(Lei nº 13.019/2014 · Lei nº 14.399/2022 · Legislação Local de Fomento)*

À Comissão de Análise / Seleção — **${edital.orgao}**

Eu, **${entity.repNome}**, CPF nº **${entity.repCpf}**, representante legal de **${entity.razao}** (CNPJ/CPF: **${entity.cnpj}**), sediada em **${entity.municipio}/${entity.uf}**, DECLARO, sob as penas da lei, que a entidade e seus dirigentes não incorrem em quaisquer das vedações legais para celebração de parceria ou recebimento de fomento cultural, não integram comissões julgadoras do presente certame e mantêm regularidade fiscal e trabalhista.

${entity.municipio}/${entity.uf}, _____ de _______________________ de ${new Date().getFullYear()}.

___________________________________________________________
**${entity.repNome}** · CPF: ${entity.repCpf}`,
    },
    {
      key: '05_Cartas_de_Anuencia.md',
      folder: '03_Anexos_Submissao_e_Patrocinio',
      shortLabel: '05. Cartas de Anuência',
      title: 'Modelos de Cartas de Anuência (Espaços e Equipe)',
      content: `# MODELO 01 – CARTA DE ANUÊNCIA DE ESPAÇO / INSTITUIÇÃO PARCEIRA

Declaramos concordar com a realização das atividades do projeto **"${project.titulo}"**, proposto por **${entity.razao}** (${entity.cnpj}), no período de **${project.periodo}**, em **${project.local}**.

${entity.municipio}/${entity.uf}, _____ de _______________________ de ${new Date().getFullYear()}.
Assinatura do Responsável pelo Espaço: ___________________________________

---

# MODELO 02 – CARTA DE ANUÊNCIA DE ARTISTA / EQUIPE TÉCNICA

Eu, **[NOME COMPLETO]**, CPF nº **[000.000.000-00]**, confirmo minha participação na função de **[Função Artística / Técnica]** no projeto **"${project.titulo}"**, de **${entity.razao}**.

${entity.municipio}/${entity.uf}, _____ de _______________________ de ${new Date().getFullYear()}.
Assinatura: ___________________________________________________________`,
    },
    {
      key: '06_Manual_CGM_Anexos_Prestacao_Contas_A_a_Q.md',
      folder: '04_Prestacao_de_Contas_Anexos_A_a_Q',
      shortLabel: '06. Anexos Contas (A-Q)',
      title: 'Caderno de Prestação de Contas (Anexos A a Q)',
      content: `# CADERNO DE PRESTAÇÃO DE CONTAS (ANEXOS A a Q)
**Projeto:** ${project.titulo} (${project.processo})
**Entidade:** ${entity.razao} (${entity.cnpj})
**Período:** ${project.periodo}

## ANEXO A – OFÍCIO DE ENCAMINHAMENTO
Encaminhamos a Prestação de Contas referente à aplicação de **${formatBRL(sumSol)}** em recursos de fomento e **${formatBRL(sumProp)}** de contrapartida, acompanhada dos extratos bancários, notas fiscais atestadas, 3 cotações (>= R$ 500,00), certidões fiscais e registros comprobatórios.

## ANEXO C & F – EXECUÇÃO DO OBJETO E METAS
${project.metas}

## ANEXO G & H – RELAÇÃO DE PAGAMENTOS
| Item | Credor | CNPJ/CPF | NF-e / RPA | Data Pagto | Valor (R$) |
| :-: | :--- | :--- | :--- | :---: | :---: |
| 01 | [Fornecedor] | [00.000.000/0001-00] | [NF-e] | ____/____/2027 | R$ 0,00 |

## ANEXO P – LISTA DE BENEFICIÁRIOS / PARTICIPANTES
| Nº | Nome Completo | Documento | Contato | Assinatura |
| :-: | :--- | :--- | :--- | :--- |
| 01 | | | | |`,
    },
  ];
}

export async function exportDossierZip(
  entity: CulturalEntity,
  edital: EditalOpportunity,
  project: DossierProject,
  budget: BudgetItem[],
  uploadedFilesMemory: Record<string, File>
): Promise<string> {
  const files = generateAllDossierFiles(entity, edital, project, budget);
  const match = computeClientMatch(entity, edital);
  const safeTitle = (project.titulo || 'Projeto')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .slice(0, 28);
  const rootName = `Konnekti_Dossie_${safeTitle}`;

  const zip = new JSZip();
  const root = zip.folder(rootName)!;

  root.file(
    '00_LEIA_ME_INDICE.txt',
    `DOSSIÊ DE CAPTAÇÃO E PRESTAÇÃO DE CONTAS — KONNEKTI\n` +
      `Edital: ${edital.titulo}\n` +
      `Fonte: ${edital.sourceName} (${edital.sourceMethod}) · ${edital.url}\n` +
      `Score de Match: ${match.score}%\n` +
      `Entidade: ${entity.razao} (${entity.cnpj}) · ${entity.municipio}/${entity.uf} (${entity.regiao})\n` +
      `Projeto: ${project.titulo}\n`
  );

  const p00 = root.folder('00_Cadastro_Entidade_SICAF')!;
  const fichaSicaf =
    `# FICHA CADASTRAL DA ENTIDADE CULTURAL\n` +
    `- Razão Social: ${entity.razao}\n` +
    `- CNPJ/CPF: ${entity.cnpj}\n` +
    `- Região/UF/Município: ${entity.regiao} / ${entity.uf} / ${entity.municipio}\n` +
    `- Categorias: ${entity.categories.join(', ')}\n` +
    `- Representante Legal: ${entity.repNome} (${entity.repEmail})\n\n` +
    `## CHECKLIST DOCUMENTAL:\n` +
    [...entity.docsJuridica, ...entity.docsFiscal]
      .map(
        (d) =>
          `- [${d.status === 'Válido' ? 'x' : ' '}] ${d.nome} | Status: ${d.status} | Validade: ${formatDateBR(d.validade)} | Cód: ${d.codigo || '—'}`
      )
      .join('\n');
  p00.file('00_Ficha_Cadastral_SICAF.md', fichaSicaf);

  [...entity.docsJuridica, ...entity.docsFiscal].forEach((doc) => {
    const file = uploadedFilesMemory[doc.id];
    if (file) {
      p00.file(file.name, file);
    }
  });

  const p01 = root.folder('01_Edital_e_Match')!;
  p01.file(
    '01_Relatorio_Match_Konnekti.md',
    `# RELATÓRIO DE MATCH KONNEKTI (${match.score}%)\n` +
      `**Edital:** ${edital.titulo}\n**Link:** ${edital.url}\n\n` +
      match.checks
        .map((c) => `- [${c.ok ? 'x' : ' '}] **${c.label}** (${c.points}/${c.maxPoints} pts): ${c.detail}`)
        .join('\n')
  );

  files.forEach((doc) => {
    const targetFolder = root.folder(doc.folder)!;
    targetFolder.file(doc.key, doc.content);
    if (doc.csvContent) {
      targetFolder.file(doc.key.replace('.md', '.csv'), doc.csvContent);
    }
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rootName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return `${rootName}.zip`;
}
