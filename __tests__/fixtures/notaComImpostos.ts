// Fixture do custo real (não é suíte: não termina em .test).
//
// Nota de um distribuidor de material de construção (Lucro Real) para uma
// loja do Simples: IPI, ICMS-ST, FCP-ST, frete, seguro e desconto rateados
// por item, ICMS próprio, PIS e Cofins destacados, e os grupos IBS/CBS de
// 2026 num dos itens. Os números seguem o layout 4.00 da NF-e; a soma das
// linhas com os acréscimos bate com o vNF.
//
//   1. Registro gaveta 3/4: 10 × 28,50 = 285,00 − 5,70 desc + 12,00 frete
//      + 14,25 IPI + 26,07 ST                    = 331,62 (33,162 cada)
//   2. Torneira parede: 4 × 45,00 = 180,00 + 7,60 frete + 19,15 ST
//      + 3,83 FCP-ST                              = 210,58 (52,645 cada)
//   3. Fita veda-rosca: 20 × 3,20 = 64,00 + 2,40 frete + 0,50 seguro
//                                                 = 66,90 (3,345 cada)
//   vNF = 609,10
export const XML_COM_IMPOSTOS = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe35261298765432000110550010000123451000012345" versao="4.00">
  <ide><nNF>12345</nNF><serie>1</serie><dhEmi>2026-12-28T09:00:00-03:00</dhEmi></ide>
  <emit><CNPJ>98765432000110</CNPJ><xNome>Distribuidora Hidraulica Beta Ltda</xNome><xFant>Hidraulica Beta</xFant><CRT>3</CRT></emit>
  <det nItem="1"><prod><cProd>RG-34</cProd><cEAN>SEM GTIN</cEAN><xProd>REGISTRO GAVETA 3/4</xProd><NCM>84818099</NCM><CEST>1003500</CEST><uCom>UN</uCom><qCom>10.0000</qCom><vUnCom>28.5000000000</vUnCom><vProd>285.00</vProd><vFrete>12.00</vFrete><vDesc>5.70</vDesc></prod>
    <imposto><ICMS><ICMS10><orig>0</orig><CST>10</CST><vBC>291.30</vBC><pICMS>18.00</pICMS><vICMS>52.43</vICMS><vBCST>436.12</vBCST><pICMSST>18.00</pICMSST><vICMSST>26.07</vICMSST></ICMS10></ICMS>
      <IPI><cEnq>999</cEnq><IPITrib><CST>50</CST><vBC>285.00</vBC><pIPI>5.00</pIPI><vIPI>14.25</vIPI></IPITrib></IPI>
      <PIS><PISAliq><CST>01</CST><vBC>279.30</vBC><pPIS>1.65</pPIS><vPIS>4.61</vPIS></PISAliq></PIS>
      <COFINS><COFINSAliq><CST>01</CST><vBC>279.30</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>21.23</vCOFINS></COFINSAliq></COFINS>
      <IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>279.30</vBC><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>0.28</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.28</vIBS><gCBS><pCBS>0.90</pCBS><vCBS>2.51</vCBS></gCBS></gIBSCBS></IBSCBS>
    </imposto></det>
  <det nItem="2"><prod><cProd>TP-01</cProd><cEAN>7890000000017</cEAN><xProd>TORNEIRA PAREDE CROMADA</xProd><NCM>84818019</NCM><uCom>UN</uCom><qCom>4.0000</qCom><vUnCom>45.0000000000</vUnCom><vProd>180.00</vProd><vFrete>7.60</vFrete></prod>
    <imposto><ICMS><ICMS10><orig>0</orig><CST>10</CST><vBC>187.60</vBC><pICMS>18.00</pICMS><vICMS>33.77</vICMS><vBCST>293.00</vBCST><pICMSST>18.00</pICMSST><vICMSST>19.15</vICMSST><vBCFCPST>293.00</vBCFCPST><pFCPST>2.00</pFCPST><vFCPST>3.83</vFCPST></ICMS10></ICMS>
      <IPI><cEnq>999</cEnq><IPINT><CST>53</CST></IPINT></IPI>
      <PIS><PISAliq><CST>01</CST><vBC>180.00</vBC><pPIS>1.65</pPIS><vPIS>2.97</vPIS></PISAliq></PIS>
      <COFINS><COFINSAliq><CST>01</CST><vBC>180.00</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>13.68</vCOFINS></COFINSAliq></COFINS>
    </imposto></det>
  <det nItem="3"><prod><cProd>FV-18</cProd><cEAN>SEM GTIN</cEAN><xProd>FITA VEDA ROSCA 18MM X 10M</xProd><NCM>39191010</NCM><uCom>UN</uCom><qCom>20.0000</qCom><vUnCom>3.2000000000</vUnCom><vProd>64.00</vProd><vFrete>2.40</vFrete><vSeg>0.50</vSeg></prod>
    <imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>66.90</vBC><pICMS>18.00</pICMS><vICMS>11.95</vICMS></ICMS00></ICMS>
      <PIS><PISNT><CST>06</CST></PISNT></PIS><COFINS><COFINSNT><CST>06</CST></COFINSNT></COFINS>
    </imposto></det>
  <total><ICMSTot><vBC>545.80</vBC><vICMS>98.15</vICMS><vBCST>729.12</vBCST><vST>45.22</vST><vFCPST>3.83</vFCPST><vProd>529.00</vProd><vFrete>22.00</vFrete><vSeg>0.50</vSeg><vDesc>5.70</vDesc><vII>0.00</vII><vIPI>14.25</vIPI><vPIS>7.58</vPIS><vCOFINS>34.91</vCOFINS><vOutro>0.00</vOutro><vNF>609.10</vNF></ICMSTot></total>
</infNFe></NFe><protNFe><infProt><chNFe>35261298765432000110550010000123451000012345</chNFe></infProt></protNFe></nfeProc>`;
