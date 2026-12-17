const HEADERS = [
  'Nome do imóvel','Endereço','Carteira','Tipo','CEP','Logradouro','Número','Complemento','Bairro','Cidade','UF',
  'Inscrição municipal','Matrícula','Cartório de registro','Descrição do gestor','Observações',
];

/** Creates a ready-to-fill Excel workbook locally; property or customer data never leaves the browser. */
export async function downloadPropertyRegistrationTemplate() {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Locações & Recebíveis';
  workbook.subject = 'Modelo para cadastro em lote de imóveis';
  const sheet = workbook.addWorksheet('Imóveis');
  sheet.addRow(HEADERS);
  sheet.addRow(HEADERS.map(() => null));
  sheet.views = [{ state:'frozen', ySplit:1 }];
  sheet.autoFilter = { from:'A1', to:`P2` };
  sheet.columns = HEADERS.map((header, index) => ({ header, key:`field${index}`, width:index===0?30:index===1?40:index===2?26:22 }));
  const header = sheet.getRow(1);
  header.height=36;
  header.eachCell(cell=>{cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF244A71'}};cell.alignment={vertical:'middle',wrapText:true};});
  for(let row=2;row<=501;row++) sheet.getCell(`D${row}`).dataValidation={type:'list',allowBlank:true,formulae:['"edificio_comercial,centro_comercial,complexo_logistico,outro"'],showErrorMessage:true,errorTitle:'Tipo inválido',error:'Escolha um dos tipos da lista.'};

  const instructions=workbook.addWorksheet('Como preencher');
  instructions.columns=[{width:28},{width:94}];
  instructions.addRows([
    ['CAMPO','COMO PREENCHER'],
    ['Uma linha por imóvel','Deixe a linha em branco se não for usar. O assistente ignora linhas completamente vazias.'],
    ['Nome do imóvel','Obrigatório. Use o nome que a equipe reconhece.'],
    ['Endereço','Obrigatório. Informe rua/avenida e número; pode incluir o endereço completo.'],
    ['Carteira','Obrigatório. Deve corresponder exatamente ao nome de uma carteira já cadastrada.'],
    ['Tipo','Opcional. Se deixar em branco, o sistema usa edifício comercial. Opções: edificio_comercial, centro_comercial, complexo_logistico ou outro.'],
    ['Demais campos','Opcionais. Preencha apenas as informações que você tem. UF deve usar duas letras, por exemplo SP.'],
    ['Importação','Envie o arquivo preenchido no chat. O assistente mostrará os registros e erros antes de pedir confirmação. Nada será gravado antes da confirmação.'],
  ]);
  instructions.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
  instructions.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF244A71'}};
  instructions.eachRow(row=>{row.height=34;row.eachCell(cell=>{cell.alignment={vertical:'middle',wrapText:true};});});

  const bytes=new Uint8Array(await workbook.xlsx.writeBuffer());
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='modelo-cadastro-varios-imoveis.xlsx';anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
