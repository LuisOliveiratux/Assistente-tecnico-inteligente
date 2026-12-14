## Testar uma infraestrutura de cabeamento instalada - os 5 métodos normalizados

Resumo: frequentemente nos fazem perguntas sobre o teste de cabos instalados que mostram que as normas geram confusão, dão poucas informações sobre a precisão e nenhuma diretriz de resolução de problemas. Esta página tenta dissipar parte dessa confusão. Mas lembre-se, como diz Bob Metcalfe, coinventor da Ethernet: «As normas são maravilhosas, pois temos onde escolher!»

## Testar os cabos de fibra óptica

Para testar as fibras de um cabo com um fotômetro e uma fonte, ou com um OTDR, é preciso estabelecer as condições de teste. Estas devem ser semelhantes ao uso real da infraestrutura depois de conectados os equipamentos (ver esquema). Para a medição de atenuação por inserção, são necessários cordões de lançamento ligando a fonte à fibra testada e cordões de recepção ligando o fotômetro. Para o OTDR, é preciso um cordão de lançamento ligando o aparelho à fibra testada e um cordão de recepção na outra extremidade.

Cinco métodos figuram em diversas normas internacionais da EIA/TIA e da ISO/IEC para testar as infraestruturas instaladas. Três empregam fonte e fotômetro (medição de atenuação por inserção), o quarto e o quinto um OTDR. O melhor é examinar os esquemas.

O método fonte/fotômetro, dito «atenuação por inserção», aproxima-se da forma como a rede realmente usa a infraestrutura: espera-se, portanto, uma atenuação próxima da vista pela rede, o que é preferível. O OTDR é um método indireto, que deduz a atenuação a partir da luz retroespalhada, o que pode divergir fortemente dos testes por inserção. Os OTDR servem mais frequentemente para verificar a atenuação das emendas ou para localizar danos.

Os três testes de atenuação por inserção diferem na forma de definir a referência «0 dB» (ausência de atenuação). Todos resultam na mesma montagem (figura 1), mas a potência de referência pode ser ajustada com um, dois ou três cordões. Esses métodos diferentes são necessários devido à variedade de conectores nos cabos e nos aparelhos de teste.

Todos os métodos comportam uma incerteza de medição. Depois de explicar a metodologia, examinaremos essa incerteza.

## Atenuação por inserção - teste em duas extremidades

Segundo a TIA OFSTP-14 (multimodo) e OFSTP-7 (monomodo), e normas internacionais análogas.

A medição de atenuação por inserção com a fonte e o fotômetro simula o uso real da infraestrutura: a fonte imita o emissor, o fotômetro o receptor. Mas exige cordões de referência ligados à fonte e ao fotômetro para se conectar ao cabo testado.

Este teste pode empregar 1, 2 ou 3 cordões de referência para ajustar a referência «0 dB». Cada forma de ajustar a referência dá uma atenuação diferente para um mesmo cabo.

## Por que três métodos?

Eles existem devido à compatibilidade entre aparelhos de teste e infraestrutura - conforme o equipamento disponha ou não de interfaces que permitam uma conexão direta ao cabo testado. As opções são:

- Se o equipamento tem conectores compatíveis com a infraestrutura, o método de um cordão convém. É geralmente o método preferido.
- Se o equipamento não tem conectores compatíveis, é preciso um método de dois ou três cordões.
- Se o equipamento não tem conectores compatíveis e estes são do tipo «plugue e receptáculo» (macho/fêmea), é preciso um método de três cordões.

Tudo depende dos conectores da infraestrutura testada e das interfaces do seu equipamento.

## Por que um método de 1 cordão?

Emprega-se quando os instrumentos têm conectores iguais aos da infraestrutura (por exemplo, SC dos dois lados). É há muito tempo o método de escolha, pois não exige compensar as conexões dos cordões de referência ao ajustar o «0 dB». Como na medição de potência de emissão evocada acima: mede-se a saída do cordão de lançamento, conecta-se à infraestrutura, injeta-se a potência por essa primeira conexão e medem-se todas as perdas. O fotômetro conecta-se à outra extremidade por um cordão de recepção, e sua medição inclui essa conexão. As duas conexões de cada extremidade são assim medidas, exatamente como o enlace real funcionará. Nenhuma correção é necessária. (Antigamente «método B» nas normas TIA.)

## Por que um método de 2 cordões?

Você tem uma infraestrutura em LC e instrumentos com interfaces SC? Use cordões de referência híbridos, SC no lado dos instrumentos e LC para acoplar à infraestrutura. Ajuste sua referência «0 dB» com um adaptador LC - essa conexão incluída - e meça lembrando (ou ignorando) que sua referência incluía uma conexão desconhecida. (Antigamente «método A».)

## Por que um método de 3 cordões?

Você precisa testar conectores que não correspondem aos dos seus instrumentos nem se acoplam entre si por serem generizados (macho/fêmea, plugue/receptáculo)? Os cordões híbridos não ajudam aqui: passa-se a um teste «por substituição de cabo». Equipe seus instrumentos com cordões híbridos e ajuste a referência com um terceiro cordão, versão curta da infraestrutura a testar. Como a maioria das infraestruturas com conectores plugue/receptáculo (cabeamento pré-fabricado MPO, conectores militares multipino) termina em conectores do mesmo gênero (os receptáculos MPO trazem os pinos), seus instrumentos terão cordões semelhantes e o cordão de referência trará os conectores de gênero oposto. (Antigamente «método C».)

Lembre-se apenas de que você obterá atenuações diferentes conforme o método de referência.

Os três métodos são aprovados pela maioria das normas; ao menos os métodos de 1 ou 3 cordões o são em todas as que conhecemos.

Em geral, as normas de rede preferem o método de 1 cordão, mas ele exige que o equipamento use os mesmos conectores que os cabos testados. Se os conectores diferem (LC no cabo, SC no testador), uma referência de 2 ou 3 cordões pode ser necessária, dando uma atenuação menor, já que a atenuação dos conectores está incluída na referência e subtraída do total. Os três métodos são aceitáveis, desde que documentados. Atenção, porém: a maioria dos balanços de enlace de rede supõe uma referência de 1 cordão, o que pode afetar a aceitação da infraestrutura.

É importante compreender que os três métodos dão leituras diferentes, por causa das conexões incluídas ao ajustar a referência de 2 ou 3 cordões. Aqui está uma explicação das diferenças (em inglês).

## Atenuação por inserção, referência de 1 cordão

Este método usa apenas um cordão de referência entre a fonte e o fotômetro. O fotômetro, dotado de um detector de grande superfície que mede toda a luz, não tem, de fato, nenhuma atenuação e mede, portanto, toda a luz proveniente do cordão de lançamento. Uma vez ajustada a referência, não retire o cordão de lançamento da fonte, pois sua potência acoplada poderia mudar ao reconectar. Durante o teste, a atenuação medida inclui a da conexão à infraestrutura, a da fibra e de todas as conexões e emendas, e a da conexão ao cordão ligado ao fotômetro.

Note que, para todos esses testes, a qualidade dos cordões de referência pesa na incerteza. Cordões com conectores ruins darão perdas mais altas que a realidade - lamentável se quisermos que a infraestrutura reflita a qualidade do seu trabalho! Os instaladores deveriam testar todos os seus cordões de referência pelo teste em uma extremidade FOTP-171. Os cordões com mais de 0,5 dB por extremidade devem ser limpos e retestados, e depois descartados se não respeitarem esse máximo. A sujeira é sempre um problema: conectores sujos dão uma atenuação mais alta e mais variável.

## Atenuação por inserção, referência de 2 cordões

Este método vem provavelmente das operadoras, onde os comprimentos eram grandes e os instrumentos reunidos uma vez por dia para a calibração, muitas vezes com conectores diferentes da infraestrutura (bicônicos no cabo, SMA nos instrumentos). O cordão de lançamento é ligado à fonte, o cordão de recepção ao fotômetro, e depois os dois são acoplados para ajustar a referência. Uma vez ajustada a referência, não retire o cordão de lançamento da fonte (potência acoplada variável), e faça o mesmo no fotômetro.

Ajustar assim a referência inclui uma atenuação de conexão (o acoplamento dos dois cordões). Ao separá-los para conectá-los ao cabo testado, a atenuação medida será inferior a essa atenuação incluída (compare o valor exibido ao do método de 1 cordão). É aproximado, pois as variações de alinhamento tornam a atenuação ligeiramente diferente a cada acoplamento.

Este método dá, portanto, uma atenuação inferior à do de 1 cordão, com uma variabilidade mais alta, pois uma conexão está incluída na referência. A sujeira sempre conta: conectores sujos no ajuste e depois limpos antes do teste dão uma atenuação mais baixa, ou até um ganho!

Por que usá-lo? Se o seu equipamento tem conectores diferentes do cabo testado, mas todos acopláveis com os adaptadores corretos. Exemplo típico: equipamento em SC e infraestrutura em LC; os cordões de referência seriam híbridos, SC no lado do equipamento e LC no lado da infraestrutura.

## Atenuação por inserção, referência de 3 cordões

Alguns conectores recentes são macho/fêmea (plugue/receptáculo), não dois machos acoplados por um adaptador. Um conector equipa o receptáculo de parede ou a bandeja, o outro o cordão. Exemplos: o MPO e o militar 38999. Eles não podem ser acoplados ao equipamento de teste, nem dois semelhantes entre si por um adaptador. Os cordões de referência serão geralmente cordões com plugues, enquanto o cabo testado terá receptáculos em cada ponta. O único meio de obter uma referência válida é empregar um curto cordão reconhecidamente bom como «dublê» do cabo a testar (muitas vezes chamado «cordão de referência de referência») para ajustar a referência. Para testar, substitui-se o cordão de referência pelo cabo a medir (daí o nome de «teste por substituição de cabo»).

Este método inclui evidentemente duas atenuações de conexão na referência: a atenuação medida será, portanto, inferior a essas duas conexões, com uma incerteza maior (compare o valor exibido ao do método de 1 cordão). A sujeira ainda conta: conectores sujos no ajuste e depois limpos dão uma atenuação mais baixa, ou até um ganho!

Por que usá-lo? Se o seu equipamento tem conectores diferentes do cabo testado e os conectores do cabo não são acopláveis entre si. Por exemplo, uma infraestrutura MPO tem dois tipos de conectores (com pinos e com furos): ao acoplar, os pinos entram nos furos para alinhar. A infraestrutura traz os pinos, os cordões os furos. Para a referência, os cordões de referência teriam furos e o terceiro cordão pinos. Como esse terceiro cordão serve de referência e depois é retirado, os cordões de referência podem acoplar-se às extremidades da infraestrutura com pinos.

Funcionando com qualquer tipo de conector, este método foi adotado por várias normas internacionais.

## Resumo: qual método de referência usar?

Para a atenuação por inserção, isso depende dos conectores do seu equipamento e dos conectores dos cabos a testar. Se a infraestrutura tem os mesmos conectores que o seu testador, ou se todos usam a férula de 2,5 mm comum aos ST, SC, FC e outros, empregue o método de um cordão.

Se o seu equipamento tem conectores ST ou SC e você precisa testar LC, talvez não tenha outra opção senão uma referência de 2 ou 3 cordões. Para comparar esses resultados a uma referência de 1 cordão, adicione uma atenuação estimada para o conector incluído na referência, digamos 0,3-0,5 dB para um conector típico em um cordão de fábrica de qualidade.

Se o seu equipamento tem conectores ST ou SC e você precisa testar conectores duplex macho/fêmea como o MT-RJ, uma referência de 3 cordões pode ser necessária. Para comparar a uma referência de 1 cordão, adicione duas vezes 0,75 dB para um MT-RJ típico em um cordão de fábrica de qualidade.

## Tabela 1 - Métodos de referência para a medição de atenuação por inserção

| Método (OFSTP-14 )      | Cordões de referência                             |   Conexões incluídas na referência | Redução estimada da atenuação medida   | Aumento estimado dos erros   |
|-------------------------|---------------------------------------------------|------------------------------------|----------------------------------------|------------------------------|
| Referência de 1 cordão  | 1 (lançamento)                                    |                                  0 | 0 dB                                   | 0 dB                         |
| Referência de 2 cordões | 2 (lançamento e recepção)                         |                                  1 | 0,2-0,75 dB                            | ±0,2 dB                      |
| Referência de 3 cordões | 3 (lançamento, recepção e «cordão de referência») |                                  2 | 0,4-1,5 dB                             | ±0,25 dB                     |

## Tabela 2 - Métodos de referência recomendados conforme o conector

| Tipo de conector              | Acopla-se ao equipamento de teste                    | Não se acopla ao equipamento de teste                |
|-------------------------------|------------------------------------------------------|------------------------------------------------------|
| Plugue a plugue com adaptador | Referência de 1, 2 ou 3 cordões                      | Referência de 2 ou 3 cordões*                        |
| Plugue a receptáculo          | Referência de 1 ou 3 cordões Referência de 3 cordões | Referência de 1 ou 3 cordões Referência de 3 cordões |

* A referência de 2 cordões é utilizável se o conector testado puder ser adaptado à interface do testador - por exemplo, um testador com interface SC, sabendo que ST e FC se acoplam ao SC via um adaptador híbrido, portanto cordões de referência SC servem.

## Cordões de referência para a medição com OTDR

O OTDR mede a partir de uma extremidade, com base na assinatura de retroespalhamento, uma medição indireta da fibra. Ele exige sempre um cordão de lançamento mais longo que a «zona morta», para que o aparelho se estabilize após a saturação pelas reflexões do pulso. O OTDR tradicionalmente serviu às redes de longa distância, muitas vezes com um único cordão de lançamento, visando o teste sobretudo a verificar as emendas. Mas esse método não mede a atenuação do conector da extremidade oposta. Adicionar um cordão a essa extremidade permite medir todo o cabo, mas anula a grande vantagem do OTDR - medir a partir de uma única extremidade -, pois um técnico deve conectar o cordão de recepção a cada fibra

## Teste OTDR só com cordão de lançamento

Só com o cordão de lançamento, o traço mostra: o cordão de lançamento, a conexão ao cabo testado (com um pico de refletância), a fibra do cabo testado e provavelmente uma reflexão na extremidade oposta se ela estiver terminada ou clivada. A maioria das terminações apresenta uma refletância que ajuda a localizar as extremidades.

Com os marcadores A (no fim do cordão de lançamento) e B (no fim do cabo testado), o OTDR mede o comprimento do cabo testado e a atenuação da conexão a esse cabo, mais a da sua fibra e de qualquer outra conexão ou emenda.

Este método não testa, contudo, o conector da extremidade oposta, por não estar acoplado a outro conector - sendo necessário um acoplamento a um conector de referência para medir uma atenuação de conexão.

## Teste OTDR com cordões de lançamento e de recepção

Com um cordão de recepção na extremidade oposta, o OTDR mede a atenuação dos dois conectores do cabo testado, da sua fibra e de qualquer outra conexão ou emenda. O marcador B colocado após a conexão ao cordão de recepção faz com que uma parte da fibra desse cordão seja incluída na medição. A maioria dos OTDR tem um método de mínimos quadrados capaz de subtrair o cabo incluído na medição de um único conector, mas isso não funciona para uma medição de atenuação em duas extremidades.

## Resultados diferentes conforme os métodos

De quanto varia a atenuação de uma infraestrutura conforme o método? A tabela abaixo dá os resultados de uma infraestrutura simulada de 520 metros em fibra multimodo, testada de quatro maneiras a 850 nm com vários conjuntos de cordões de referência. Não usamos cordão de recepção para o quinto método, mas medimos nos dois sentidos. Dez conjuntos de cordões diferentes e medições repetidas permitiram calcular uma média (comparável ao que várias equipes encontrariam) e o desvio-padrão, índice estatístico de reprodutibilidade.

| Método de teste               | Resultado - atenuação em dB, desvio-padrão   |
|-------------------------------|----------------------------------------------|
| Referência de 1 cordão        | 2,96 dB, ±0,02 dB                            |
| Referência de 2 cordões       | 2,66 dB, ±0,20 dB                            |
| Referência de 3 cordões       | 2,48 dB, ±0,24 dB                            |
| OTDR, só cordão de lançamento | 1,91 dB / 2,05 dB (sentidos inversos)        |

Note como a atenuação reflete nossas observações. O método de 1 cordão dá uma atenuação mais alta, mas uma incerteza bem menor (desvio-padrão). Os métodos de 2 e 3 cordões dão menos, por terem subtraído a atenuação dos conectores incluída na referência, com uma incerteza mais alta devido à maior variância na conexão. A medição OTDR é nitidamente inferior às três outras e difere de 0,14 dB conforme o sentido. Mesmo adicionando à atenuação OTDR a diferença média de atenuação de conector dos outros testes (cerca de 0,25 dB), chegaríamos apenas a 2,1-2,2 dB, bem menos que qualquer teste por inserção.

Para aprofundar o que mede cada método e por que a incerteza difere, veja a página da FOA. Leia «Loss Math» (em inglês).

## Interpretar os dados

Qual é a atenuação desta infraestrutura? Todas essas medições respeitam estritamente as normas internacionais: a você escolher! Mas isso pode gerar problema na conexão dos equipamentos de rede.

A maioria dos balanços de potência de rede foi escrita em torno de um teste por inserção com referência de 1 cordão. Se o seu cabo foi testado de outra forma, a atenuação menor medida dará uma falsa margem de sistema. Com as redes rápidas recentes (Gigabit Ethernet, Fibre Channel), de margens de potência bem mais estreitas, isso pode gerar problema.

A atenuação diferente com OTDR vem de sua metodologia totalmente distinta: ele deduz a medição a partir da luz retroespalhada, ao passo que a inserção mede diretamente por transmissão. As alegações de uso de condicionadores de modos para fazer correlacionar OTDR e inserção não se revelaram reprodutíveis em testes independentes da FOA (leia o relatório, PDF em inglês). Uma medição OTDR em uma extremidade, a mais comum, não testa o conector da extremidade oposta. As normas recentes evocam, e por vezes exigem, um cordão de recepção para o OTDR, o que teria acrescentado 0,2-0,3 dB à atenuação do teste detalhado acima. Mas ter de usar um cordão de recepção anula a vantagem do OTDR: poder medir a partir de uma extremidade por um único técnico.