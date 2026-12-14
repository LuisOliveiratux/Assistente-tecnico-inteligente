## O reflectômetro óptico no domínio do tempo (OTDR)

Depois de estudar esta página, você pode baixar gratuitamente um simulador de OTDR para PC (em inglês).

O reflectômetro óptico no domínio do tempo (OTDR) serve para testar a integridade dos cabos de fibra óptica. Ele verifica a atenuação das emendas, mede o comprimento e localiza os defeitos. Também é usado com frequência para criar uma «imagem» de um cabo recém-instalado. Mais tarde, pode-se comparar o traço original a um segundo traço obtido em caso de problema. A análise de um traço OTDR é sempre facilitada pela documentação do traço original, criado na instalação.

Os OTDRs são especialmente eficazes em cabos longos (mais de cerca de 250 metros) ou em infraestruturas que contenham emendas. Os dados produzidos geralmente servem para criar uma imagem chamada «traço» ou «assinatura», rica em informações para o usuário treinado, que pode ser armazenada para referência ou comparada a um plano em caso de falha. Os OTDRs não devem ser usados para medir a atenuação por inserção - essa tarefa cabe antes à fonte e ao fotômetro. O OTDR simplesmente mostra onde os cabos terminam e confirma a qualidade das fibras, conexões e emendas. Naturalmente, os traços também servem para a solução de problemas, revelando onde estão as rupturas quando comparados à documentação da instalação.

## Como funciona um OTDR?

Ao contrário da fonte e do fotômetro, que medem diretamente a atenuação, o OTDR procede de maneira indireta. A fonte e o fotômetro reproduzem o transmissor e o receptor do enlace, de modo que a medição se correlaciona bem com a atenuação real. Já o OTDR explora um fenômeno óptico próprio da fibra para medir indiretamente a atenuação.

O principal fator de atenuação é o espalhamento. Na fibra, a luz é espalhada em todas as direções, parte dela de volta em direção à fonte. O OTDR utiliza essa «luz retroespalhada» (backscatter), bem como a luz refletida pelos conectores ou pelas extremidades clivadas.

O OTDR é composto por um transmissor laser de alta potência que envia um pulso na fibra. A luz retroespalhada e refletida retorna pela fibra e é direcionada a um receptor sensível por um acoplador. A cada medição, o OTDR emite um pulso de altíssima potência e mede a luz de retorno ao longo do tempo. A cada instante, a luz observada é aquela espalhada pelo pulso que atravessa uma região da fibra. Veja o pulso do OTDR como uma «fonte virtual» criada pelo espalhamento, que testa toda a fibra entre ela e o OTDR à medida que avança. Como a velocidade do pulso pode ser calibrada a partir do índice de refração do núcleo, o OTDR correlaciona a luz retroespalhada a uma localização real e cria uma exibição da quantidade retroespalhada em cada ponto.

Alguns cálculos entram em jogo. Como a luz precisa fazer o percurso de ida e volta, isso deve ser levado em conta no cálculo do tempo (dividi-lo por dois). Também é preciso dividir a atenuação por dois, já que a luz a sofre nos dois sentidos. Como a perda de potência é logarítmica, a potência é medida e exibida em dB.

A quantidade de luz retroespalhada de volta ao OTDR é proporcional ao retroespalhamento da fibra, à potência de pico do pulso e à sua duração. Para obter mais luz retroespalhada, pode-se aumentar a potência de pico, alargar o pulso ou emitir mais pulsos fazendo a média dos sinais de retorno. Os três são empregados em muitos OTDRs, com controle parcial pelo usuário.

Traço OTDR típico. O pulso de alta potência satura o receptor e cria uma «zona morta» perto do aparelho. A escala de distância indica o comprimento testado e a localização dos «eventos» (emendas, conectores, tensões, rupturas). A inclinação do traço fornece a atenuação da fibra; as quedas de potência após um evento medem-se como atenuações.

Os OTDRs são sempre usados com um cordão de lançamento e, muitas vezes, um cordão de recepção. O cordão de lançamento (às vezes chamado de «supressor de pulso») deixa o OTDR se estabilizar após o pulso que cria a zona morta e fornece um conector de referência para medir a atenuação do primeiro conector do cabo testado. Um cordão de recepção na extremidade oposta também permite medir o conector daquela ponta.

## A informação contida no traço

Diz-se que uma imagem vale mais que mil palavras, e a imagem do OTDR (o «traço») exige muitas para descrever toda a sua informação! Examine o diagrama ao lado.

A inclinação do traço fornece o coeficiente de atenuação da fibra, calibrado em dB/km pelo OTDR. Para medi-lo, é preciso um comprimento razoável de fibra sem distorção nas extremidades (resolução do OTDR, saturação por reflexões fortes). Se a fibra parecer não linear em uma extremidade, sobretudo perto de um evento refletivo, evite esse trecho.

Conectores e emendas são «eventos». Ambos mostram uma atenuação, mas conectores e emendas mecânicas também apresentam um pico refletivo, cuja altura indica o nível de reflexão - salvo saturação do receptor, caso em que o pico tem um topo achatado e uma cauda.

Às vezes, a atenuação de uma boa emenda por fusão é fraca demais para ser vista: bom para o sistema, mas confuso para o operador. É essencial conhecer os comprimentos de todas as fibras, para saber onde procurar os eventos e não se deixar confundir por eventos incomuns (como os fantasmas, descritos mais adiante).

Os picos refletivos revelam a resolução do OTDR: não se conseguem distinguir dois eventos mais próximos do que a largura de pulso permite. Geralmente empregam-se pulsos mais largos para ver mais longe e mais estreitos quando se precisa de resolução, à custa da distância.

Aqui está uma lição interativa para aprender a ler um traço OTDR, oferecida pela Fiber U da FOA (em inglês).

## Realizar medições com o OTDR

## Atenuação da fibra pelo método dos dois pontos

O OTDR mede a distância e a atenuação entre dois marcadores. Isso serve para medir a atenuação de um comprimento de fibra (o OTDR calcula o coeficiente) ou a de um conector ou de uma emenda.

Para medir o comprimento e a atenuação da fibra, colocam-se os marcadores de um lado e de outro do trecho desejado. O OTDR calcula a distância entre eles, lê a diferença de potência nos dois pontos onde os marcadores cruzam o traço e calcula a atenuação (em dB), depois o coeficiente de atenuação dividindo a atenuação pela distância, expresso em dB/km.

Para uma boa medição, é preciso um trecho relativamente longo, garantia de uma boa base: distâncias curtas dão atenuações fracas e uma incerteza mais alta. Também é aconselhável afastar-se dos eventos (emendas, conectores), pois o OTDR pode ter um tempo de estabilização após eles, sobretudo se forem refletivos, o que cria não linearidades devidas ao instrumento.

## Atenuação da fibra pelo método dos mínimos quadrados

Se o traço estiver ruidoso, o OTDR pode empregar a análise por mínimos quadrados (LSA). Ele mede distância e atenuação entre os dois marcadores, mas calcula matematicamente a reta de melhor ajuste para reduzir o ruído. Quando os marcadores enquadram uma parte ruidosa, a ferramenta de atenuação por mínimos quadrados (2-pt LSA) calcula a atenuação em dB entre os cursores. Olhando de perto, vê-se uma espessa linha cinza tracejada entre os marcadores, indicando o melhor ajuste, com a média de todo o ruído.

## Atenuação de emenda pelo método dos dois pontos

O OTDR mede a distância até o evento e a atenuação em um evento - conector ou emenda - entre os dois marcadores.

Para medir uma atenuação de emenda, aproxime os dois marcadores da emenda, cada um mais ou menos à mesma distância do seu centro. A emenda não será tão nítida quanto aqui, pois a resolução e o ruído tornam o traço menos preciso. O OTDR calcula a atenuação em dB entre os dois marcadores.

As medições de conector ou de emenda que apresentam reflectância são muito semelhantes, exceto pelo aparecimento de um pico, devido à reflexão de retorno.

## Atenuação de emenda pelo método dos mínimos quadrados (LSA)

O OTDR mede distância e atenuação em um evento entre os dois marcadores, mas calcula a reta de melhor ajuste pelos mínimos quadrados para reduzir o ruído.

Você talvez tenha notado: os marcadores estão separados por certa distância, que inclui a atenuação de um pouco de fibra de cada lado do evento. A maioria dos OTDRs calcula a atenuação extrapolando os traços da fibra dos dois lados, sem influência do comprimento. O método chama-se «aproximação por mínimos quadrados», daí o termo «LSA» dos menus dos OTDRs.

Ajustar a LSA supõe colocar vários marcadores: um sobre o pico, os dois marcadores habituais perto do evento e os dois marcadores de extremidade que definem os segmentos usados para a análise. Esses segmentos devem ser suficientemente longos para uma boa medição, sem se aproximar de outros eventos.

## A reflectância

O OTDR mede a quantidade de luz devolvida tanto pelo retroespalhamento da fibra quanto pela reflexão de um conector ou de uma emenda. A luz refletida é determinada pelas diferenças de índice de refração entre as duas fibras unidas

(função da composição do vidro) ou pelo ar no interstício, frequente nas terminações e emendas mecânicas.

É um processo complexo que envolve a linha de base do OTDR, o nível de retroespalhamento e a potência do pico refletido. Como toda medição por retroespalhamento, ela tem uma incerteza bastante alta, mas a vantagem de mostrar onde estão os eventos refletivos para corrigi-los se necessário. Saiba mais sobre a medição de reflectância e os métodos alternativos (em inglês).

Escolhendo a medição de reflectância e colocando o cursor direito (azul) sobre o pico de reflexão e o cursor esquerdo (vermelho) logo à esquerda dele, o OTDR mede a reflectância.

## Testar uma infraestrutura de cabeamento

Um dos usos mais comuns do OTDR é o teste de uma infraestrutura instalada. Para fazer bem, é preciso empregar cordão de lançamento e cordão de recepção, a fim de incluir o teste dos conectores de cada extremidade.

Os marcadores devem ser colocados antes da primeira conexão (cordão de lançamento para a infraestrutura) e depois da última (infraestrutura para o cordão de recepção), para incluir as duas conexões das pontas. Alguns OTDRs são programados para esse teste por mínimos quadrados; também se pode empregar a ferramenta LSA colocando os segmentos sobre os cordões de lançamento e de recepção.

## Comparar traços

Comparar dois traços na mesma janela é útil para confirmar a coleta de dados e contrapor diferentes métodos em uma mesma fibra. Também se compara um traço de solução de problemas a um traço obtido logo após a instalação, para ver o que mudou. Todos os OTDRs oferecem essa função: copiar um traço e colá-lo sobre outro. Aqui está um exemplo.

Os dois traços provêm da mesma infraestrutura multimodo, em comprimentos de onda diferentes. A diferença de inclinação reflete o coeficiente de atenuação diferente: a linha azul (em cima) representa o cabo a 1300 nm, a verde (embaixo) o mesmo cabo a 850 nm. Nota-se também uma diferença de reflectância na emenda - uma variação devida ao comprimento de onda não tem nada de incomum.

Outras razões para comparar dois traços:

- Comparar várias fibras de um mesmo cabo para ver se elas diferem.
- Comparar traços obtidos em datas diferentes para ver se o cabo mudou.
- Comparar em diferentes comprimentos de onda, pois a fibra é mais sensível às tensões nos grandes comprimentos de onda, o que permite localizar os pontos de tensão devidos à instalação.
- Comparar em diferentes larguras de pulso (abaixo) para escolher o melhor compromisso ruído/resolução, ou encontrar eventos mascarados por pulsos largos.

## Ajustar os parâmetros do OTDR para melhores resultados

## Média (averaging)

Os OTDRs podem coletar várias amostras e fazer a média dos resultados. Os dois traços ao lado provêm da mesma infraestrutura, com os mesmos ajustes, exceto o número de médias. O da esquerda é uma única medição; o da direita é a média de 1024 pulsos.

Note a diferença de distância antes que o ruído se torne significativo. À esquerda (nRep = 1, um único traço), o ruído fica notável já a partir de 3 km. À direita, permanece muito fraco até o fim do cabo, a 5,5 km.

Para alcançar maiores distâncias com boa resolução, mais médias com um pulso curto costuma ser a melhor escolha - só é preciso mais tempo por traço.

## Largura de pulso

Ajustar a largura de pulso é outro meio de ganhar distância, já que a potência aumentada cria um sinal de retroespalhamento mais forte, mas à custa da resolução entre eventos. Os pulsos mais longos dão traços menos ruidosos e um maior alcance, mas reduzem a capacidade de resolver e identificar os eventos, e o pulso satura o OTDR, diminuindo sua capacidade de ver os eventos próximos.

Ajuste a largura de pulso ao valor mais curto que permita ao OTDR alcançar o fim da infraestrutura com um número razoável de médias. Há, evidentemente, compromissos. Para tempos de teste curtos, transige-se por um pulso mais longo a fim de reduzir o ruído; para mais resolução, faz-se mais médias com pulsos curtos. Em geral, o cabeamento de instalações (premises) emprega o pulso mais curto possível e a longa distância um pulso médio para o primeiro teste. A análise do traço indica em seguida o bom compromisso.

## Comprimento de onda

Como a fibra tem uma atenuação mais fraca nos grandes comprimentos de onda, também se pode empregar a fonte de grande comprimento de onda para medir em alcances maiores com uma melhor relação sinal-ruído. Isso se vê na seção anterior sobre a comparação de traços.

## Índice de refração

O índice de refração é a calibração da velocidade da luz na fibra, que o OTDR usa para calcular as distâncias. Como um cabo de fibra óptica contém cerca de 1 % de fibra em excesso, o comprimento real do cabo é menor nessa mesma proporção que o da fibra. O OTDR mede sobre a fibra, não sobre o cabo: é preciso, portanto, estimar o comprimento do cabo. Com um cabo longo que tenha marcas de distância, pode-se medi-lo com o OTDR e ajustar o índice de refração ao comprimento real do cabo. Nesse caso, sugerimos medir várias fibras e fazer a média.

## A incerteza de medição do OTDR

A principal fonte de incerteza em uma medição com o OTDR é função do coeficiente de retroespalhamento - a parte do pulso espalhada de volta ao OTDR. O OTDR observa o sinal de retorno e calcula a atenuação a partir do decaimento da luz recebida. Essa luz retroespalhada não é constante: depende da atenuação da fibra e do diâmetro do núcleo. Uma fibra mais atenuante espalha mais. Ao observar duas fibras diferentes unidas, a diferença de retroespalhamento entre elas é uma fonte importante de erro.

Se as duas fibras forem idênticas (emenda de uma fibra rompida), o retroespalhamento é o mesmo dos dois lados e o OTDR exibe a atenuação real. Mas, se elas diferem, os coeficientes de retroespalhamento devolvem uma porcentagem diferente de luz. Se a primeira fibra for mais atenuante do que a que vem depois da conexão, a porcentagem de luz devolvida cai: a atenuação medida incluirá a atenuação real mais um erro devido ao menor nível de retroespalhamento, superestimando-a. No sentido inverso, de uma fibra pouco atenuante para uma fibra muito atenuante, o retroespalhamento aumenta, subestimando a atenuação. Se a diferença de retroespalhamento ultrapassar a atenuação da emenda, obtém-se um «ganho» (gainer), grande fonte de confusão para os iniciantes.

Observação: mesmo que o OTDR exiba atenuações diferentes (ou um ganho) conforme o sentido, a atenuação real da emenda é idêntica nos dois. Um contato técnico em um fabricante de fibra explicou: «Em monomodo, há apenas um modo. A atenuação é a simples sobreposição dos modos das duas fibras, idêntica nos dois sentidos, com um único modo se propagando.» As diferenças bidirecionais são apenas um artefato do método OTDR. Fazer a média da atenuação dos dois sentidos dá a atenuação real.

Um verdadeiro «ganho» - uma emenda a 35 km em um enlace instalado.

Aqui está outro traço que ilustra os ganhos tais como aparecem com frequência na instalação real. O ganho n° 1 é um trecho de fibra de forte retroespalhamento, provavelmente com uma diferença de diâmetro de campo modal, emendado no enlace. A primeira emenda desse segmento mostra um ganho, a segunda uma forte atenuação.

O evento 1 levanta um ponto importante: também há «perdas». Um ganho em um sentido torna-se uma perda no outro - a mesma diferença de coeficiente de retroespalhamento. Daí sérios problemas de emenda se testarmos apenas em um sentido: no sentido «perda», a atenuação exibida é sempre a atenuação real mais a diferença de retroespalhamento, de modo que até uma emenda muito boa exibe uma forte atenuação. Isso é um problema se reemendarmos para corrigir, pois a medição continua sempre errada.

O evento n° 2 mostra outra boa maneira de saber que uma atenuação de emenda do OTDR não é confiável. Veja como a inclinação da fibra é bem mais forte nesse segmento? Compare com o diagrama acima: basta medir a atenuação da fibra de cada lado e ver se o sentido vai de forte para fraca atenuação, ou o inverso.

Essa fonte de erro, sempre presente, pode ser praticamente eliminada medindo-se nos dois sentidos e fazendo a média; muitos OTDRs a têm programada em suas rotinas. É o único meio de medir com precisão a atenuação das emendas em linha.

## OTDR ou OLTS?

Muitas normas internacionais não autorizam o uso apenas do OTDR para medir a atenuação de uma infraestrutura instalada: elas exigem uma medição por inserção com o OLTS ou com a fonte e o fotômetro. Para muitos cabos de planta externa (outside plant), o OTDR é, no entanto, considerado suficiente. Saiba mais: os 5 métodos de teste e a precisão (em inglês).

## Os «fantasmas» do OTDR

Ao testar cabos curtos com conectores muito refletivos, você provavelmente encontrará «fantasmas» (ghosts). Eles vêm da luz refletida pelo conector da extremidade oposta, que faz idas e vindas na fibra até se atenuar ao nível do ruído.

Os fantasmas são muito confusos: parecem ser verdadeiros eventos refletivos como conectores, mas não mostram nenhuma atenuação. Se você vir um evento refletivo onde não deveria haver nenhuma conexão, enquanto a conexão do cordão de lançamento ao cabo testado é muito refletiva, procure fantasmas nos múltiplos do comprimento do cordão de lançamento ou do primeiro cabo testado.

Em cabos muito curtos, as reflexões múltiplas podem realmente enganar você! Vimos um cabo julgado ruim no OTDR por estar «rompido no meio». Na verdade, ele era muito curto, e a imagem fantasma o fazia parecer rompido no meio, como o traço ao lado. O testador não havia olhado a escala de distância: teria notado que a «ruptura» estava a 40 metros e que o cabo tinha apenas 40 metros. O fantasma a 80 metros lhe parecia ser o fim do cabo!

Eliminam-se os fantasmas reduzindo as reflexões, por exemplo com um fluido de casamento de índice na extremidade do cordão de lançamento.