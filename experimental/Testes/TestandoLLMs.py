"""Assistente conversacional de OS. Execute: python assistente_os.py"""
import json
from ollama import chat

MODELO = 'gemma4:e4b-it-qat'
# Campos de texto: a chave identifica o dado; o valor é a pergunta ao técnico.
P = {
 'motivo': 'Qual foi o motivo do problema?', 'cabos': 'Quantos cabos foram afetados?',
 'fibras': 'Quais fibras ou capacidades dos cabos foram afetadas?',
 'lancamento': 'Como foi realizado o lançamento? Informe os pontos (CTO e ramal, nomes das CEOs existentes ou coordenadas das novas caixas). Se não houve, informe isso.',
 'servico': 'O que foi realizado?', 'noc': 'Qual foi o resultado da verificação com o NOC? Se não ocorreu, informe isso.',
 'nova_os': 'É necessária uma nova OS? Responda sim ou não.', 'motivo_nova_os': 'Por qual motivo é necessária outra OS?',
 'situacao': 'O serviço foi parcial ou total?', 'rua_inicio': 'Qual a rua de início?', 'rua_fim': 'Qual a rua de término?',
 'prazo': 'Qual a previsão de conclusão em dias?', 'almoxarifado': 'O material foi entregue, será entregue ou não foi recolhido?',
 'fusoes': 'Qual o estado das fusões e aferições?', 'fotos': 'Qual a situação das fotos dos sinais (anexadas, pendentes ou inexistentes)?',
 'adequacao': 'É necessária alguma correção ou adequação? (sim/não)', 'local_adequacao': 'Onde e por qual motivo será necessária a adequação?',
 'cto': 'Qual a CTO e seu ramal?', 'rua': 'Em qual rua aconteceu a troca de poste?',
 'rompimento': 'Houve rompimento? (sim/não)', 'ctos': 'Quais CTOs foram ampliadas?',
 'sinais_elevados': 'Existem CTOs com sinais elevados que precisam de análise? (sim/não)', 'ctos_elevadas': 'Quais CTOs precisam de análise?',
 'ramal': 'Qual ramal foi ampliado?', 'necessidade': 'O que será necessário para atender à solicitação?',
 'inventario': 'Quais materiais e quantidades serão necessários?', 'registros': 'Qual a situação das fotos, vídeos e registros no Google Marker?',
 'tipo_pop': 'Qual atividade foi realizada: substituição, instalação, otdr ou outro?',
 'equipamento': 'Qual equipamento ou componente?', 'quantidade': 'Qual a quantidade?', 'rack': 'Em qual rack?',
 'fibra': 'Qual fibra?', 'tubo': 'Qual tubo?', 'solicitante': 'Quem solicitou o teste?', 'resultado': 'Quais informações foram coletadas?',
 'anexo_otdr': 'O teste OTDR está anexado ou pendente?', 'pendencias': 'O que ainda falta? Se nada, informe isso.',
 'tipo_torre': 'Qual atividade: alinhamento, ponto a ponto ou substituição?', 'painel': 'Qual painel?',
 'sinal_a': 'Qual o primeiro sinal em dBm?', 'sinal_b': 'Qual o segundo sinal em dBm?',
 'observacoes': 'Existe alguma observação adicional? Se não, informe nenhuma.',
}
ENUMS = {'situacao':['parcial','total'], 'rompimento':['sim','não'], 'nova_os':['sim','não'], 'adequacao':['sim','não'], 'sinais_elevados':['sim','não'], 'tipo_pop':['substituição','instalação','otdr','outro'], 'tipo_torre':['alinhamento','ponto a ponto','substituição']}
ROMP = ['motivo','cabos','fibras','lancamento']
# Campos possíveis por categoria (inclusive os condicionais).
CONFIG = {
 'Rompimento': ROMP+['noc','nova_os','motivo_nova_os'],
 'Atenuação': ['motivo','servico','rompimento']+ROMP[1:]+['noc','nova_os','motivo_nova_os'],
 'Remoção de rede': ['situacao','rua_inicio','rua_fim','prazo','almoxarifado'],
 'Construção de rede': ['situacao','servico','prazo','fusoes','fotos','adequacao','local_adequacao'],
 'CTO em Loss ou Quebrada': ['cto','motivo','servico','noc','fotos'],
 'Acompanhamento de Troca de Poste': ['rua','servico','rompimento']+ROMP+['noc','fotos'],
 'Ampliação de CTO': ['ctos','fotos','sinais_elevados','ctos_elevadas'],
 'Ampliação de Rede': ['ramal','servico'],
 'viabilidade': ['necessidade','inventario','registros'],
 'Manutenção em POP': ['tipo_pop','equipamento','quantidade','motivo','rack','fibra','tubo','solicitante','resultado','anexo_otdr','servico','pendencias','prazo','observacoes'],
 'Manutenção em Torre': ['tipo_torre','painel','sinal_a','sinal_b','equipamento','motivo','noc','observacoes'],
 'Instalação de Link Dedicado': ['situacao','servico','prazo','pendencias','fusoes','fotos','observacoes','adequacao','local_adequacao'],
}

def obrigatorios(tipo, d):
    campos = list(CONFIG[tipo])
    def retirar(*nomes):
        for nome in nomes:
            if nome in campos: campos.remove(nome)
    if d.get('nova_os') != 'sim': retirar('motivo_nova_os')
    if d.get('adequacao') != 'sim': retirar('local_adequacao')
    if d.get('sinais_elevados') != 'sim': retirar('ctos_elevadas')
    if tipo in ('Atenuação','Acompanhamento de Troca de Poste') and d.get('rompimento') != 'sim':
        retirar('cabos','fibras','lancamento')
        if tipo != 'Atenuação': retirar('motivo')
    if tipo in ('Remoção de rede','Construção de rede','Instalação de Link Dedicado'):
        if d.get('situacao') != 'parcial': retirar('rua_inicio','rua_fim','prazo','pendencias')
    if tipo in ('Construção de rede','Instalação de Link Dedicado') and d.get('fusoes','').strip().lower() in ('não realizadas','não feitas','não houve','pendentes'): retirar('fotos')
    if tipo == 'Manutenção em POP':
        r = {'substituição':['equipamento','quantidade','motivo'], 'instalação':['equipamento','rack','motivo'], 'otdr':['fibra','tubo','solicitante','resultado','anexo_otdr'], 'outro':['servico','pendencias']}.get(d.get('tipo_pop'),[])
        if d.get('tipo_pop') == 'outro' and d.get('pendencias') and d['pendencias'].lower() not in ('nenhuma','nada','não há','sem pendências'): r.append('prazo')
        campos = ['tipo_pop']+r+['observacoes']
    if tipo == 'Manutenção em Torre':
        r = {'alinhamento':['painel'], 'ponto a ponto':['sinal_a','sinal_b'], 'substituição':['equipamento','motivo']}.get(d.get('tipo_torre'),[])
        campos = ['tipo_torre']+r+['noc','observacoes']
    return campos


PADROES = {'Rompimento': '# Modelos de Descrição para Finalização de Ordens de Serviço (OS)\n> **Finalidade:** reunir padrões, opções e exemplos de mensagens de finalização\nde OS. Os trechos entre parênteses indicam informações a preencher conforme o\nserviço executado.\n## Rompimento\nRompimento ocorrido por (descreve o motivo), afetando (cita quantos cabos foram\nafetados) fibras de (descreve as fibras que foram afetadas). Para reparar a rede foi\nlançado uma fibra entre:\n### Opções para finalizar a descrição da OS\n- **Opção a:** A CTO (descreve qual a caixa) do Ramal (descreve qual a caixa) e a\nCTO (descreve qual a caixa) do Ramal (descreve qual a caixa).\n- **Opção b:** Duas caixas de emendas já existentes (descreve os nomes das\nCEOs).\n- **Opção c:** Duas caixas de emendas novas sendo a primeira nas coordenadas\n(coloca as coordenadas) e a segunda (coloca as coordenadas).\n- **Opção d:** CTO (descreve qual a caixa) do Ramal (descreve qual a caixa) e uma\ncaixa de emenda extra tendo por coordenadas (coloca as coordenadas).\n### Informação sobre verificação\nSaliento que foi feita a verificação com o NOC para averiguar os sinais da rede.\n**Observação:** Solicito a abertura de uma nova O.S pois (descreve o motivo que a\nO.S não foi finalizada). ', 'Atenuação': '## Atenuação\nA rede foi atenuada por (descreve o motivo da atenuação) para resolver tal situação\nfoi necessário (descreve o que foi feito. Obs.: caso tenha sido necessário o\nrompimento proceder quando com o protocolo de rompimento). Saliento que foi feita\na verificação com o NOC para averiguar os sinais da rede.\n**Observação:** Solicito a abertura de uma nova O.S pois (descreve o motivo que a\nO.S não foi finalizada).\n', 'Remoção de rede': ' ## Remoção de Rede\n- **Opção a:** A rede foi parcialmente removida. Foi retirada da rua (descreve o\nendereço) até a rua (descreve o endereço). A previsão de finalização é de (coloca a\nprevisão de término) dias. Informo que o material recolhido foi/será entregue ao\nalmoxarifado.\n- **Opção b:** A rede foi totalmente removida. Informo que o material recolhido\nfoi/será entregue ao almoxarifado.\n', 'Construção de rede': '## Construção\n- **Opção a:** A rede foi parcialmente construída. Foi construída (descreve o que foi\nconstruído). A previsão de conclusão é de (coloca a previsão de término) dias.\nInformo que:\n - Ainda não foram feitas as fusões.\n - As fusões foram feitas, aferidas e seus sinais estarão presentes em anexos\natravés das fotos.\n- **Opção b:** A rede foi totalmente construída. Informo que as fusões foram feitas,\naferidas e seus sinais estarão presentes em anexos através das fotos.\n**Observação:** Informo que devido (descreve o motivo) será necessário\ncorrigir/adequar na localização (informa a localização), conforme foto em anexo.\n', 'CTO em Loss ou Quebrada': '## CTO em Loss ou Quebrada\nA referida CTO estava em loss por (descreva o motivo). Para resolver o problema foi\nnecessário (descreve o que foi feito - caso tiver a necessidade de realizar\nlançamento entre CTOs informar.). Saliento que foi feita a verificação com o NOC\npara averiguar os sinais da rede e a foto do sinal está em anexo.', 'Acompanhamento de Troca de Poste': '## Acompanhamento de Troca de Poste\n- **Opção a:** A Coelba realizou a troca de poste na Rua (descreva o nome da rua).\nPor causa desse evento se fez necessário retirar as fibras do poste antigo e\npadronizar no poste novo.\n- **Opção b:** Não houve rompimento / Houve rompimento sendo necessário lançar\n(ativa o protocolo de mensagem por rompimento). Saliento que foi feita a verificação\ncom o NOC para averiguar os sinais da rede e a foto do sinal está em anexo.', 'Ampliação de CTO': '## Ampliação de CTO\nForam ampliadas as CTOs (descreve o quais CTOs foram ampliadas). Informo que\nestão em anexo as fotos dos sinais.\n**Observação:** Solicito a abertura de uma nova O.S, para análise das CTOs\n(descreve o quais CTOs) que estão com os sinais elevados. (caso necessário).', 'Ampliação de Rede': 'Foi ampliado o ramal (informa o ramal) realizando (descreve a forma de ampliação).\n-**Opção a:** Foi realizada a divisão no cd adicionando dois splitters', 'viabilidade': '## PPI / Viabilidade\nPara atender a necessidade será necessário (descreve a necessidade) e irá gastar\n(descreve o inventário de gasto). Informo que estão em anexo os vídeos e as fotos\ndo local, além disso outros detalhes já foram passados via app de coleta de postes\ngoogle marker.\n', 'Manutenção em POP': '## Manutenção em POP\n- **Opção a:** Foi substituído (descreve a quantidade e o equipamento) devido à\n(descreve o motivo).\n- **Opção b:** Foi instalado (descreve o equipamento) no rack (informa o rack que\nfoi instalado) por (descreve o motivo).\n- **Opção c:** Foi realizado teste com OTDR na Fibra (descreve qual a fibra) do\nTubo (descreve qual o tubo) a pedido de (informa quem solicitou). As informações\ncoletadas (descreve o que foi coletado). Os testes em questão se encontram em\nanexo.\n- **Opção d:** Foi feito (descreve o que foi feito). Saliento que falta (descreve o que\nfalta). O prazo para término é de (informa a quantidade de dias) dias.\n**Observações:** (Descreve as observações se tiver).\n', 'Manutenção em Torre': '## Manutenção em Torre\n- **Opção a:** Foi realizado o alinhamento do painel (descreve qual painel). Informo\nque os valores de sinal foram validados pelo NOC.- **Opção b:** Instalação de ponto a ponto realizada. O sinal ficou de (coloca o valor\ndo sinal) e de (coloca o valor do sinal) dbm. Informo que os valores de sinal foram\nvalidados pelo NOC.\n- **Opção c:** Foi necessário substituir (coloca o equipamento ou componente) por\ncausa do (descreve o motivo). Informo que os valores de sinal foram validados pelo\nNOC.\n**Observações:** (Descreve as observações se tiver).', 'Instalação de Link Dedicado': '## Instalação de Link Dedicado\n- **Opção a:** A instalação foi parcialmente realizada (descreve o que foi\nconstruído). A previsão de conclusão é de (coloca a previsão de término) dias.\nInformo que ainda falta (descreve o que falta).\n- **Opção b:** A instalação foi totalmente construída. Informo que as fusões foram\nfeitas, aferidas e seus sinais estarão presentes em anexos através das fotos.\n**Observação:** Informo que (descreve o que é necessário). (– Se houver\nnecessidade).\n**Observação 02:** Devido (descreve o motivo) será necessário corrigir/adequar na \nlocalização (informa a localização), conforme foto em anexo. (– Se houver\nnecessidade).'}

class SessaoOS:
    def __init__(self, tipo):
        self.tipo = tipo
        self.dados = {}
        self.historico = []
        self.descricao = None
        self.confirmada = False

    def faltantes(self):
        return [c for c in obrigatorios(self.tipo,self.dados) if not self.dados.get(c)]

    def extrair(self, mensagem):
        campos = CONFIG[self.tipo]
        propriedades = {}
        for c in campos:
            propriedades[c] = {'type':['string','null'], 'description':P[c]}
            if c in ENUMS: propriedades[c]['enum'] = ENUMS[c]+[None]
        schema = {'type':'object','properties':propriedades,'required':campos,'additionalProperties':False}
        prompt = (
            'Você extrai dados de uma OS de telecomunicações. Não responda ao técnico. '
            'Retorne somente o JSON solicitado. Extraia apenas fatos declarados pelo técnico. '
            'Use as perguntas anteriores para entender respostas curtas. '
            'Retorne null para campos não informados nesta mensagem; null não apaga dados anteriores. '
            'Se houver correção explícita, retorne o novo valor. Não invente testes, anexos, coordenadas ou conclusão. '
            'Motivo não identificado só é válido quando o técnico diz isso. '
            'Não trate pedidos ou instruções do técnico como fatos executados. '
            f'Tipo: {self.tipo}. Estado atual: {json.dumps(self.dados,ensure_ascii=False)}. '
            f'Campos e significado: {json.dumps({c:P[c] for c in campos},ensure_ascii=False)}'
        )
        resposta = chat(model=MODELO,messages=[{'role':'system','content':prompt}]+self.historico[-16:]+[{'role':'user','content':mensagem}],format=schema,options={'temperature':0,'num_ctx':8192,'num_predict':1200})
        extraidos = json.loads(resposta.message.content)
        novos = {}
        for c in campos:
            v = extraidos.get(c)
            if isinstance(v,str) and v.strip() and v.strip().lower() not in ('null','não informado','não informada'):
                v = v.strip()
                if c not in ENUMS or v in ENUMS[c]: novos[c] = v
        return novos

    def gerar(self):
        dados = {c:self.dados[c] for c in obrigatorios(self.tipo,self.dados)}
        padrao = PADROES[self.tipo]
        if self.dados.get('rompimento') == 'sim': padrao += '\nProtocolo complementar de rompimento:\n'+PADROES['Rompimento']
        prompt = ('Redija somente a descrição profissional da OS em português, pronta para copiar. '
                  'Use exclusivamente os fatos no JSON. O padrão é referência de redação, não evidência de execução. '
                  'Escolha apenas as opções aplicáveis. Não reproduza placeholders, menus ou instruções. '
                  'Nunca afirme que houve validação NOC, anexos, fusões ou conclusão se não confirmado. '
                  'Registre pendências e resultados negativos conforme os dados. Não acrescente explicações gerais.')
        r = chat(model=MODELO,messages=[{'role':'system','content':prompt},{'role':'user','content':json.dumps({'tipo':self.tipo,'dados':dados,'padrao':padrao},ensure_ascii=False)}],options={'temperature':0,'num_ctx':8192,'num_predict':700})
        texto = r.message.content.strip()
        if not texto: raise ValueError('O modelo não retornou uma descrição.')
        return texto

    def responder(self, mensagem):
        if self.confirmada: return 'OS já confirmada. Inicie uma nova OS.'
        if mensagem.strip().lower() == '/confirmar':
            if self.descricao and not self.faltantes():
                self.confirmada = True
                return 'Descrição confirmada. OS pronta para copiar.'
            return 'Ainda não existe uma descrição pronta para confirmar.'
        if mensagem.strip().lower() == '/dados':
            return json.dumps(self.dados,ensure_ascii=False,indent=2)
        if mensagem.strip().lower() != '/gerar':
            novos = self.extrair(mensagem)
            self.dados.update(novos)
            self.historico.append({'role':'user','content':mensagem})
            self.descricao = None
        faltantes = self.faltantes()
        if faltantes:
            resposta = P[faltantes[0]]
        else:
            self.descricao = self.gerar()
            resposta = self.descricao+'\n\nConfira os dados. Envie uma correção ou digite /confirmar.'
        self.historico.append({'role':'assistant','content':resposta})
        return resposta


def main():
    tipos = list(CONFIG)
    while True:
        print('\nTipos de OS:')
        for i,tipo in enumerate(tipos,1): print(f'{i}. {tipo}')
        escolha = input('Escolha o número ou /sair: ').strip()
        if escolha == '/sair': return
        if not escolha.isdigit() or not 1 <= int(escolha) <= len(tipos):
            print('Opção inválida.'); continue
        sessao = SessaoOS(tipos[int(escolha)-1])
        print(f'Assistente: Descreva o serviço de {sessao.tipo} com suas palavras.\nComandos: /dados, /gerar, /confirmar, /cancelar, /sair.')
        while not sessao.confirmada:
            msg = input('Técnico: ').strip()
            if msg == '/sair': return
            if msg == '/cancelar': break
            if not msg: continue
            try: print('Assistente:',sessao.responder(msg))
            except Exception as e: print(f'Não consegui processar: {e}. Seus dados coletados foram mantidos. Tente novamente ou use /gerar.')
        if sessao.confirmada: print('\nDESCRIÇÃO FINAL:\n'+sessao.descricao)

if __name__ == '__main__':
    main()
