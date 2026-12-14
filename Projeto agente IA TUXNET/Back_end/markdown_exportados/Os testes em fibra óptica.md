## Os testes em fibra óptica

Guia de Referência da FOA sobre fibra óptica - assunto: os testes

Os testes servem para avaliar o desempenho dos componentes, das infraestruturas de cabeamento e dos sistemas de fibra óptica. Durante o desenvolvimento dos componentes - fibra, conectores, emendas, fontes LED ou laser, detectores e receptores - os testes confirmam suas especificações e ajudam a entender como funcionarão em conjunto. Os projetistas de infraestruturas e de redes apoiam-se nessas especificações para determinar se uma rede será adequada às aplicações previstas.

Esta página concentra-se na infraestrutura de cabeamento instalada, mas outras páginas do site cobrem muitos outros aspectos. Consulte a seção Testes do guia online da FOA para muito mais detalhes (em inglês).

Uma vez os cabos instalados, emendados e terminados, eles devem ser testados. Para qualquer infraestrutura, é preciso verificar a continuidade e a polaridade, a perda por inserção de ponta a ponta e, depois, diagnosticar os eventuais problemas. Para um cabo longo de planta externa (outside plant) com emendas intermediárias, provavelmente vai-se querer verificar cada emenda no OTDR, único meio de garantir que estejam boas. Como usuário da rede, pode-se também querer medir a potência na transmissão e na recepção, pois é essa medida que indica se o sistema está funcionando corretamente.

Os testes são objeto da maioria das normas do setor, pois é preciso verificar as especificações dos componentes e sistemas de forma coerente. Uma lista das normas da fibra óptica encontra-se no site da FOA, e as próprias normas de teste da FOA estão disponíveis gratuitamente aqui (em inglês).

O teste mais importante é sem dúvida a medida da perda por inserção de uma infraestrutura instalada, realizada com uma fonte e um medidor de potência óptica (LSPM) ou um conjunto de medição de perda (OLTS). Todas as normas internacionais o exigem para garantir que a infraestrutura respeite seu orçamento de potência (link loss budget) antes da aceitação da instalação.

Os testes em fibra óptica exigem ferramentas e instrumentos específicos, escolhidos conforme os componentes ou infraestruturas a medir. Consulte o jargão e os instrumentos de teste para uma descrição desses aparelhos.

## Para começar

Mesmo sendo técnico experiente, mantenha estes pontos em mente.

## 1. Tenha as ferramentas e os aparelhos de medição certos

- Microscópio de inspeção óptica, de preferência um microscópio de vídeo 100-200×
- Fonte e medidor de potência, conjunto de medição de perda (OLTS) ou kit de teste com os adaptadores certos para a infraestrutura a medir
- Cordões de referência compatíveis com os cabos a medir e adaptadores de acoplamento, inclusive híbridos se necessário
- Traçador de fibra ou localizador visual de falhas
- Material de limpeza: kits de limpeza a seco ou lenços sem fiapos e álcool puro
- Opcional: OTDR com cordões de lançamento e de recepção para as obras de planta externa (outside plant) e para a resolução de problemas

[Saiba mais sobre os instrumentos de teste.](https://fiberu.org/Basic-PT/ref/testing/Instruments/instr.html)

## 2. Saiba usar o seu equipamento

Antes de começar, reúna suas ferramentas, verifique se funcionam e se você e seus instaladores sabem usá-las. É difícil fazer o trabalho quando é preciso ligar para o fabricante desde a obra! Experimente todo o seu equipamento no escritório antes de sair. Use-o para testar cada um dos seus cordões de referência nos dois sentidos, pelo método de perda em uma extremidade, a fim de garantir que estejam todos bons. Se o seu medidor de potência tem memória interna, saiba também usá-la: muitas vezes é possível adaptar os relatórios às suas necessidades - ajuste tudo isso antes do campo, pois numa obra, tempo é dinheiro!

## 3. Conheça a rede que você está testando

Essa é uma parte importante da documentação mencionada acima. Providencie os planos de cabeamento de cada fibra a medir e calcule um orçamento de potência (link loss budget) para saber quais resultados esperar. Prepare uma planilha de todos os cabos e fibras antes do campo e imprima uma cópia para registrar suas medidas. Você pode anotá-las à mão ou, se o seu medidor de potência tiver memória, mantêlas a bordo para imprimi-las ou transferi-las na volta.

Sobre o uso de uma fonte (segurança ocular): as fontes, inclusive de teste, são geralmente de potência baixa demais para ferir os olhos, mas ainda assim recomenda-se verificar os conectores no medidor de potência antes de olhar. Além disso, a maioria das fontes emite no infravermelho, invisível e, portanto, mais perigoso. Os microscópios de inspeção concentram toda a luz no olho e aumentam o risco. Alguns sistemas DWDM e CATV de operadoras são de potência muito elevada e poderiam ser nocivos: mais vale prevenir do que remediar. Leia a nossa página Segurança.

## A inspeção visual

## O traçado visual

O controle de continuidade com o traçador visual permite garantir que as fibras não estejam rompidas e acompanhar o trajeto de uma fibra de ponta a ponta através de muitas conexões - para verificar a polaridade de um conector duplex, por exemplo. O aparelho parece uma lâmpada ou uma caneta, com uma fonte de lâmpada ou LED que se acopla a um conector. Conecte a fibra ao traçador e olhe a outra extremidade para ver a luz transmitida no núcleo. Sem luz na ponta, volte às conexões intermediárias para encontrar o trecho defeituoso.

Um bom exemplo de economia: testar uma fibra na bobina antes de puxá-la, para verificar se não foi danificada no transporte. Procure sinais visíveis de dano (bobina rachada, dobras, etc.). O traçador também ajuda a localizar a próxima fibra a medir com o kit. Nos distribuidores, use-o para verificar se cada conexão associa de fato as duas fibras corretas! E, para garantir que as fibras certas estejam ligadas ao transmissor e ao receptor, use o traçador no lugar do transmissor e o seu olho no lugar do receptor (lembre-se de que as ligações funcionam no infravermelho: você não verá nada a olho nu - mas pode tentar com a câmera de um telefone, em inglês).

## A localização visual de falhas

Uma versão mais potente do traçador, o localizador visual de falhas (VFL), usa um laser visível capaz também de encontrar as falhas. A luz laser vermelha é bastante potente para controlar a continuidade, traçar fibras ao longo de vários quilômetros, localizar as emendas nos distribuidores e revelar as rupturas ou os conectores de alta perda. Vê-se literalmente a fuga de luz numa ruptura, pelo brilho vermelho vivo atravessando a capa de muitos cabos simplex amarelos ou laranja (exceto capas pretas ou cinzas, é claro). Seu uso mais valioso: encontrar as falhas nos cabos curtos ou perto do conector, onde os OTDR não as veem.

Pode-se também usá-lo para verificar e otimizar visualmente as emendas mecânicas ou os conectores pré-polidos/de emenda: minimizando visualmente a fuga de luz, obtém-se a emenda de menor perda. Na verdade, nem cogite esses conectores prépolidos/de emenda sem VFL: nenhum outro método garantirá um bom rendimento.

Segurança ocular do VFL (segurança): os VFL usam luz visível. Olhar a saída de uma fibra iluminada por um VFL é desconfortável - ainda bem, pois a potência é elevada e você não deveria fixá-la. Para traçar, olhe a fibra de lado para detectar a presença de luz.

## A inspeção visual dos conectores ao microscópio

Os microscópios de inspeção servem para examinar os conectores a fim de confirmar um bom polimento e detectar as falhas: riscos, defeitos de polimento, sujeira. Permitem controlar a qualidade da terminação e também diagnosticar problemas. Um conector bem feito apresenta um acabamento liso, polido, sem riscos, e a fibra não mostra fissuras, lascas nem sinal de saliência ou de retração (pistonamento).

Os microscópios servem também para inspecionar os conectores antes do acoplamento ou da medida, para garantir que estejam limpos. O processo é: inspecionar, limpar e reinspecionar para confirmar a limpeza. Repita conforme necessário.

A ampliação pode ir de 30 a 400×, mas uma ampliação média é preferível. Os melhores microscópios permitem inspecionar o conector sob vários ângulos, inclinando-o ou por iluminação oblíqua. Verifique se ele dispõe de um adaptador fácil para os seus conectores.

Microscópios com saída de vídeo facilitam hoje o exame da face de extremidade, alguns analisando até o acabamento por software. Bem mais caros do que os microscópios ópticos clássicos, eles simplificam a inspeção e aumentam fortemente a produtividade.

E lembre-se de verificar a ausência de potência no cabo antes de examiná-lo ao microscópio, para proteger seus olhos! O microscópio concentra toda potência presente e a focaliza no olho, com consequências potencialmente perigosas. Alguns microscópios têm filtros que removem o infravermelho, por segurança.

## Potência óptica - potência ou perda? (medidas «absolutas» e «relativas»)

Quase toda medida em fibra óptica trata de uma potência óptica expressa em dB. A potência de saída de um transmissor ou de entrada de um receptor são medidas de potência «absolutas»: mede-se o valor real. A perda é uma medida «relativa»: a diferença entre a potência injetada num componente (cabo, emenda, conector) e a que sai dele. Essa diferença antes/depois do componente é o que chamamos de perda óptica, e ela define o desempenho de um cabo, conector, emenda, etc. Até o OTDR

(ver abaixo) mede uma potência óptica para deduzir a perda. Reserve um instante para saber mais sobre o «dB», a unidade de potência e de perda em fibra óptica (em inglês).

## Medir a potência

A potência está para um sistema de fibra óptica assim como a tensão está para um circuito elétrico: é o que faz tudo funcionar! É preciso potência suficiente, mas não demais. Pouca demais, e o receptor não distingue mais o sinal do ruído; demais, e ele satura, causando também erros.

Medir a potência requer apenas um medidor de potência (a maioria tem um adaptador rosqueado compatível com o conector testado), um cordão reconhecidamente bom (do tamanho de fibra certo, pois a potência acoplada depende do núcleo) e uma pequena ajuda da eletrônica da rede para ligar o transmissor. Lembre-se: ajuste o medidor de potência na escala certa (geralmente dBm, às vezes microwatts, nunca «dB» - escala relativa reservada à perda!) e no comprimento de onda certo, compatível com a fonte do sistema (850, 1300, 1550 nm para o vidro; 650 ou 850 nm para a POF). Siga as instruções do aparelho (e não descubra o equipamento na obra: experimente-o antes no escritório!).

Para medir, conecte o medidor de potência ao cabo ligado à fonte cuja saída você quer medir. Isso pode ser no receptor para medir a potência recebida, ou por meio de um cordão de referência (testado e bom) ligado ao transmissor para medir a potência transmitida. Ligue o transmissor/a fonte, deixe alguns minutos de estabilização, ajuste o comprimento de onda e anote a potência medida. Compare-a com o valor especificado do sistema: suficiente, mas não demais.

Lembrete: o dB serve para medir a perda, o dBm a potência, e quanto mais negativo é um número, maior é a perda. Ajuste sua referência zero antes de medir uma perda e verifique-a de tempos em tempos.

[Saiba mais sobre a medição de potência (em inglês).](https://www.thefoa.org/tech/ref/testing/test/power.html)

## A calibração das medidas de potência óptica

Calibrar um aparelho de medição de potência supõe estabelecer um padrão de referência rastreável a um laboratório nacional (como o NIST nos Estados Unidos) para comparação, na calibração de cada medidor de potência ou instrumento. A calibração é feita a 850, 1300 e 1550 nm. O NIST usa atualmente um medidor de potência de laboratório que circula entre os labs como padrão de transferência.

Os aparelhos assim calibrados apresentam uma incerteza de cerca de ±5 % em relação aos padrões primários do NIST. Os limites decorrem das inconsistências inerentes ao acoplamento óptico (cerca de 1 % a cada transferência) e das leves variações de calibração em comprimento de onda. O NIST trabalha continuamente com os fabricantes e os labs privados para reduzir essa incerteza.

A recalibração deveria ser anual, mas a experiência mostra que a precisão raramente muda de forma notável durante esse período, desde que a eletrônica não falhe. Como a calibração exige um investimento considerável, os aparelhos devem ser enviados ao fabricante de origem ou a um lab privado. Saiba mais sobre a calibração de potência óptica (em inglês).

## Medir a perda óptica ou por inserção

A perda de um cabo é a diferença entre a potência injetada no lado do transmissor e a que sai no lado do receptor. Medi-la (fala-se também de «perda por inserção») supõe medir a potência óptica perdida num cabo (perda da fibra, dos conectores e das emendas) com uma fonte e um medidor de potência (LSPM) ou um conjunto de medição de perda (OLTS). A medida é feita nos comprimentos de onda apropriados: o multimodo geralmente a 850 nm e opcionalmente a 1300 nm (fontes LED), o monomodo a 1310 nm e opcionalmente a 1550 nm (fontes laser). A perda medida é comparada à perda estimada para a ligação, o «orçamento de potência (link loss budget)».

A medida de perda por inserção é feita acoplando o cabo a medir a cordões de referência reconhecidamente bons, cuja potência de lançamento calibrada torna-se a referência «0 dB». Por que cordões de referência? Por que não simplesmente ligar o cabo a medir entre uma fonte e um medidor de potência? Por várias razões:

- É preciso um cordão para medir a potência de saída da fonte, a fim de calibrar o «0 dB».
- Para medir a perda dos conectores, é preciso acoplá-los a um conector semelhante reconhecidamente bom. Ponto importante muitas vezes mal explicado: a perda de um conector é na verdade a de uma «conexão» - um par de conectores acoplados. Testar um conector supõe, portanto, acoplá-lo a um conector de referência, ele próprio de alta qualidade para não falsear a medida.
- Testar com um cordão de referência em cada extremidade simula uma infraestrutura conectada por cordões aos equipamentos de transmissão.

Além de um medidor de potência, é preciso uma fonte de teste, compatível com o tipo de fibra (geralmente LED em multimodo, laser em monomodo) e com o comprimento de onda (850, 1300, 1550 nm) do cabo medido. Para certas normas, é

preciso acrescentar um condicionamento modal (enrolamento em mandril) a fim de respeitar as condições de lançamento.

Geralmente é preciso um ou dois cordões de referência, conforme a medida. A precisão depende da qualidade deles, já que são acoplados ao cabo medido. A qualidade e a limpeza dos conectores dos cordões de lançamento e de recepção são o fator mais importante da precisão. Teste sempre os seus cordões de referência pelo método em uma extremidade (abaixo) antes de começar!

Os organismos de normalização nunca conseguiram especificar a qualidade dos cordões de referência em termos de tolerâncias estreitas sobre a fibra e os conectores. A melhor recomendação é escolher cordões de baixa perda, testados «em uma extremidade» conforme a FOTP-171.

## Cordões de referência e adaptador de acoplamento

Para acoplar os cordões de referência aos cabos a medir, são precisos adaptadores de acoplamento. Eles são tão importantes para uma baixa perda quanto a qualidade dos conectores, pois é o adaptador que alinha corretamente as duas férulas. Devem manter-se limpos, como os conectores, e ser substituídos após certo número de usos, pois se desgastam. Suas luvas de alinhamento podem ser de plástico, metal ou cerâmica. As luvas plásticas dos adaptadores mais baratos não devem servir às medidas: desgastam-se em poucas inserções e deixam um resíduo poeirento. Os adaptadores metálicos duram bem mais e alinham melhor: são adequados. As luvas cerâmicas são as melhores - melhor alinhamento, praticamente indesgastáveis.

Para medir a perda, é preciso ajustar a potência de referência - o «0 dB». Um ajuste correto dessa referência de lançamento é crucial!

Limpe os seus conectores (em inglês) e instale o seu equipamento assim: ligue a fonte, escolha o comprimento de onda de teste. Ligue o medidor de potência, escolha a escala «dBm» ou «dB» e o mesmo comprimento de onda. Meça a potência: é a sua referência para todas as medidas de perda. Se o medidor de potência tem uma função «zero», ajuste-a como referência.

Algumas obras mostram um ajuste da referência com um cordão de lançamento e um cordão de recepção acoplados, ou mesmo três cordões. As normas incluem de fato esses três métodos. Veja a explicação das opções de medida de perda de um cabo. Os métodos de dois ou três cordões são adequados a certos testes e são o único meio de medir quando os conectores da infraestrutura diferem dos do equipamento de teste (em inglês), mas eles reduzem a perda medida no valor da perda entre os seus cordões de referência no ajuste do «0 dB». Além disso, se um dos cordões estiver defeituoso, ajustar a referência com os dois oculta o problema: você poderia então medir com cordões ruins, falseando todas as suas medidas. A EIA/TIA-568 e a OFSTP-14/7 autorizam qualquer método, desde que seja registrado com os dados.

## Medir a perda

Dois métodos servem para medir a perda: o «teste de cordão», que chamamos de «perda em uma extremidade» (TIA FOTP-171), e o «teste de infraestrutura instalada», a «perda em duas extremidades» (TIA OFSTP-14 em MM e OFSTP-7 em SM) (em inglês). O primeiro usa apenas o cordão de lançamento, o segundo acrescenta um cordão de recepção ligado ao medidor de potência.

A perda em uma extremidade mede-se acoplando o cabo a medir ao cordão de lançamento de referência e medindo a potência na outra ponta. Mede-se então a perda do conector acoplado ao cordão de lançamento mais a de toda fibra, emenda ou conector do cabo. Como o conector da outra extremidade, acoplado ao medidor de potência, aponta para um detector de grande área em vez de outro conector, ele não tem de fato perda alguma e não é incluído. Esse método, descrito pela FOTP-171, permite também a resolução de problemas: pode-se inverter o cabo para testar separadamente os conectores de cada extremidade.

Medida de perda por inserção em uma extremidade, para cordões ou para testar um conector de um cabo

Num teste em duas extremidades, conecta-se o cabo a medir entre dois cordões de referência, um na fonte, o outro no medidor de potência. Mede-se então a perda de dois conectores (um por extremidade) mais a de todo o cabo intermediário, conectores e emendas incluídos. É o método da OFSTP-14 (multimodo; a OFSTP-7 em monomodo), o teste normalizado de perda de uma infraestrutura instalada.

Existem três formas de ajustar a referência, com um, dois ou três cordões. O método original da TIA-568 é o de um cordão, mas ele não funciona com todos os conectores e interfaces: as normas passaram então a autorizar qualquer método, desde que documentado com os dados. A maioria das normas aceita, portanto, um, dois ou três cordões de referência, desde que se registre o método. Os resultados diferem conforme o método, por causa das conexões (0, 1 ou 2) incluídas no ajuste do «0 dB». Eis uma explicação desse ponto (em inglês). Abaixo, uma animação do que ocorre quando se mede o mesmo cabo por cada uma dessas opções.

## O condicionamento modal das fibras multimodo

A maioria das normas de teste multimodo prevê um condicionamento modal, a fim de criar condições de teste normalizadas que garantam resultados reprodutíveis. O método habitual emprega uma fonte cuja saída atende a um critério normalizado, acoplada a um cordão de lançamento de referência sobre o qual um enrolamento em mandril remove os modos de ordem superior. Os fabricantes também oferecem condicionadores de modos.

As normas podem diferir, inclusive conforme as fibras. As normas internacionais exigem uma grandeza de condicionamento modal chamada fluxo encerclado (encircled flux), mas a TIA-568 só a exige para as fibras OM3/4/5, autorizando um método anterior para as fibras legadas (OM1, OM2).

Os cordões de lançamento com fibra insensível à curvatura podem não atender aos métodos habituais de condicionamento e são geralmente desaconselhados como cordões de lançamento; mas, como a maioria das fibras multimodo é hoje insensível à curvatura, essa exigência talvez esteja obsoleta.

## Que perda esperar ao medir cabos?

Antes de medir - de preferência já na concepção - calcule um orçamento de potência (link loss budget) da infraestrutura para entender os resultados esperados (em inglês). Além de valores de referência, isso confirma que os equipamentos de transmissão funcionarão. É difícil generalizar, mas eis alguns pontos de referência:

- Por emenda: 0,1-0,2 dB por fusão, 0,3 dB por emenda mecânica.
- Por conector: 0,3-0,5 dB para os conectores colados-polidos, 0,75 para os prépolidos/de emenda (0,75 no máximo segundo a TIA-568).
- Fibra monomodo: cerca de 0,4 dB/km a 1300 nm, 0,25 dB/km a 1550 nm.
- Fibra multimodo: cerca de 3 dB/km a 850 nm, 1 dB/km a 1300 nm.

Para a perda de uma infraestrutura, calcule aproximadamente:

(0,5 dB × número de conectores) + (0,2 dB × número de emendas) + perda da fibra no comprimento total.

## Dicas de resolução de problemas

Em caso de perda elevada, inverta o cabo e meça no outro sentido pelo método em uma extremidade. Como este só testa o conector de uma ponta, pode-se isolar um conector defeituoso: é o do lado do cordão de lançamento quando se mede uma perda alta.

Uma perda alta no teste em duas extremidades isola-se remedindo em uma extremidade e invertendo o sentido, para ver se um conector de extremidade está ruim. Se a perda for idêntica, é preciso testar cada trecho separadamente para isolar a falha ou, se ele for bastante longo, usar um OTDR.

Se nenhuma luz passa (perda muito elevada - escuridão total no traçador visual), é provavelmente um conector, e as opções são limitadas. A melhor: isolar o cabo em questão, cortar o conector de uma extremidade (a cara ou coroa) e torcer para que fosse o certo (uma chance em duas!).

## A medida com OTDR

Os OTDR são instrumentos poderosos para as infraestruturas de fibra óptica, desde que se saiba ajustá-los e interpretar os resultados. Em mãos experientes, localizam as falhas, medem o comprimento dos cabos e verificam a perda das emendas. Dentro de certos limites, medem também a perda de uma infraestrutura. O único parâmetro que não medem é a potência óptica na transmissão ou na recepção.

Os OTDR servem quase sempre nos cabos de planta externa (outside plant) para verificar a perda de cada emenda e localizar as zonas de tensão devidas à instalação. São também ferramentas de resolução de problemas muito usadas, capazes de localizar os problemas. A maioria carece de resolução em distância para os cabos curtos das redes de premises (premises).

Usar bem um OTDR supõe entender seu funcionamento, seu ajuste e a análise das curvas. A maioria oferece um modo «teste automático»: usá-lo sem entender o aparelho nem verificar manualmente seu trabalho leva frequentemente a erros.

## Como funciona um OTDR

Ao contrário da fonte e do medidor de potência, que medem diretamente a perda, o OTDR procede indiretamente. A fonte e o medidor de potência reproduzem o transmissor e o receptor da ligação, de modo que a medida correlaciona-se bem com a perda real do sistema.

O OTDR, por sua vez, deduz a perda a partir da luz retroespalhada pela fibra. Ele funciona como um radar: envia um pulso laser de alta potência e espreita os sinais de retorno originados do retroespalhamento na fibra ou da reflexão nas interfaces de conectores ou de emendas.

A todo instante, a luz vista pelo OTDR é a espalhada pelo pulso que atravessa uma região da fibra. Só uma pequena parte é retroespalhada em direção ao OTDR, mas, com pulsos mais largos, receptores sensíveis e a média do sinal, é possível medir por distâncias bastante longas.

Como a velocidade do pulso na fibra é calibrável, o OTDR mede o tempo, calcula a posição do pulso e correlaciona a luz retroespalhada a uma localização real. Ele cria assim uma exibição da quantidade de luz retroespalhada em todo ponto.

Como o pulso é atenuado ao longo da fibra e perde potência nos conectores e emendas, a porção retroespalhada diminui em consequência, produzindo uma imagem da perda real. Cálculos são necessários para transformar isso numa exibição, ocorrendo o processo duas vezes: na ida a partir do OTDR e na volta do espalhamento do pulso.

Uma curva OTDR contém muitas informações. A inclinação do traço dá o coeficiente de atenuação da fibra, calibrado em dB/km pelo OTDR. Para medir a perda da fibra, é preciso um comprimento bastante grande sem distorção nas extremidades (resolução do OTDR, saturação por fortes reflexões). Se a fibra parecer não linear numa extremidade, sobretudo perto de um evento refletor como um conector, evite esse trecho para a medida.

Notou o grande pulso inicial? Ele vem do pulso de teste refletido pelo conector do OTDR, que satura seu receptor. A recuperação do receptor cria a «zona morta» perto do OTDR. Para evitá-la, use sempre um cordão de lançamento de comprimento suficiente.

Conectores e emendas são chamados de «eventos» no jargão OTDR. Ambos mostram uma perda, mas conectores e emendas mecânicas apresentam também um pico refletor que os distingue das emendas por fusão. A altura do pico indica o nível de reflexão, salvo se ele saturar o receptor - o pico tem então um topo plano e uma cauda, sinal de saturação. A largura do pico dá a resolução em distância, isto é, a proximidade na qual o OTDR pode detectar dois eventos.

Eis uma lição interativa para aprender a ler uma curva OTDR, oferecida pelo Fiber U da FOA (em inglês).

Os OTDR detectam também os problemas de instalação. Uma fibra rompida aparece como um fim de fibra bem mais curto que o cabo, ou como uma emenda de alta perda no lugar errado. Uma tensão excessiva (dobra, raio apertado demais) parece uma emenda mal posicionada.

## Limites do OTDR

A resolução limitada em distância torna o OTDR muito difícil de usar em rede local ou em edifício, onde os cabos frequentemente têm apenas algumas centenas de metros. Ele tem dificuldade em resolver os detalhes dos cabos curtos e corre o risco de exibir «fantasmas» devidos às reflexões nos conectores, o que confunde mais do que ajuda.

## Usar o OTDR

Algumas precauções facilitam a medida. Primeiro, use sempre um cordão de lançamento longo, que deixa o OTDR estabilizar-se após o pulso inicial e serve de referência para o primeiro conector. Comece sempre com a largura de pulso mais baixa (melhor resolução) e um alcance no mínimo o dobro do comprimento do cabo. Faça um traço inicial e veja como ajustar os parâmetros.

## O teste dos componentes

Os fabricantes de componentes realizam testes aprofundados para qualificar seus projetos, verificar os processos de fabricação e controlar os produtos antes da expedição. As fibras são testadas em dimensões (núcleo, casca, ovalização, concentricidade), em desempenho (coeficiente de atenuação, largura de banda ou dispersão), em características físicas (resistência, flexibilidade) e em resistência às condições ambientais (temperatura, umidade e muitas outras, inclusive ao longo do tempo). Os cabos acrescentam testes ambientais ainda mais severos.

Conectores e emendas são testados por grandes lotes para determinar a perda média esperada em instalação normal. Os testes ambientais refletem os dos cabos, com às vezes ensaios para aplicações especiais (vibrações para veículos, navios, aeronaves). Transceptores, WDM, amplificadores de fibra e outros componentes passam por testes de desempenho óptico e elétrico. A maioria desses testes é normalizada para permitir uma comparação justa.

## A caracterização de fibra

À medida que as taxas de transmissão ultrapassam 10 Gbit/s e as distâncias 20 km, tornou-se importante testar a largura de banda das fibras monomodo de planta externa (outside plant). Isso é particularmente verdadeiro para as antigas infraestruturas cujas taxas de transmissão se elevam, tendo essas fibras sido fabricadas segundo outras normas para redes mais lentas. As instalações novas também são geralmente testadas assim, para garantir o suporte a taxas superiores a 100 Gbit/s e ao DWDM.

Os testes de campo tratam da dispersão cromática (CD), da dispersão modal de polarização (PMD) e da atenuação espectral (SA)

## O restabelecimento

Talvez chegue o momento em que será preciso diagnosticar e reparar a infraestrutura. Para uma aplicação crítica ou uma grande rede, esteja preparado para fazê-lo você mesmo; as pequenas redes podem confiar a tarefa a uma empresa. Se você pretende fazê-lo por conta própria, tenha o material pronto (cabos sobressalentes, emendas mecânicas, conectores de terminação rápida, etc., mais os aparelhos de medição) e alguém que saiba usá-lo.

Nunca é demais insistir na necessidade de uma boa documentação. Sem saber para onde vão os cabos, seu comprimento ou sua perda medida, você andará em círculos desde o início. É preciso também ferramentas de diagnóstico e de reparo, e peças: máquina de fusão ou emendas mecânicas, cabos sobressalentes. Aliás, quando você instala cabo, guarde as sobras para o restabelecimento!

E a primeira coisa a determinar é se o problema vem dos cabos ou dos equipamentos. Um simples medidor de potência testa a saída das fontes e a entrada dos receptores, e um traçador visual verifica a continuidade. Se o problema está na infraestrutura, o OTDR é a ferramenta seguinte para localizar a falha.