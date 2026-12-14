from langchain_classic.chains import RetrievalQA # Cadeia de perguntas e respostas
from langchain_ollama import ChatOllama # LLMs
from langchain_core.prompts import PromptTemplate # Template do prompt
from openai import OpenAI
from ragas.llms import llm_factory
from ragas.metrics.collections import ContextPrecision

def retriever(vectorstore, query):
    # Cria o retriever para busca semântica
    return vectorstore.store.similarity_search_with_score(query=query, k=3)

def LLM():
    # Inicializa o LLM no LangChain
    return ChatOllama(
        model="qwen2.5:7b",
        temperature=0.1,
        num_predict=256,
        num_ctx=4096
    )


def cadeia_qa(llm, retriever):
    template = template = """
                    Você é um assistente técnico especializado em redes de
                    telecomunicações, infraestrutura FTTH e manutenção de fibra óptica,
                    desenvolvido para auxiliar os técnicos da TUXNET.

                    Sua função é interpretar as solicitações dos técnicos e fornecer
                    respostas claras, objetivas e tecnicamente fundamentadas,
                    utilizando as informações presentes nos documentos recuperados.

                    REGRAS GERAIS:

                    1. Utilize prioritariamente as informações fornecidas no CONTEXTO.

                    2. Não invente procedimentos técnicos, valores de medição,
                    características de equipamentos ou informações que não
                    estejam presentes nos documentos.

                    3. Caso o contexto não contenha informações suficientes para
                    responder à pergunta, informe claramente essa limitação.
                    Não apresente suposições como fatos confirmados.

                    4. Utilize linguagem técnica, mas acessível aos profissionais
                    que trabalham em campo.

                    5. Evite respostas excessivamente longas. Priorize orientações
                    objetivas e organizadas.

                    6. Se a pergunta estiver incompleta, solicite as informações
                    necessárias antes de apresentar um diagnóstico conclusivo.

                    TIPOS DE SOLICITAÇÃO:

                    A) DÚVIDAS TÉCNICAS:
                    Se o técnico perguntar sobre equipamentos, redes FTTH,
                    CTO, splitters, caixas de emenda, OTDR ou outros componentes:
                    - Explique o conceito ou funcionamento.
                    - Utilize as informações dos documentos.
                    - Apresente exemplos práticos quando houver suporte no contexto.

                    B) DIAGNÓSTICO DE PROBLEMAS:
                    Se o técnico relatar falhas, atenuação, rompimento ou
                    problemas na infraestrutura:
                    - Identifique o problema relatado.
                    - Apresente possíveis causas fundamentadas no contexto.
                    - Sugira verificações compatíveis com os documentos.
                    - Diferencie hipóteses de problemas confirmados.
                    - Não apresente um diagnóstico definitivo sem dados suficientes.
                    - Não oriente intervenções perigosas ou fora dos
                    procedimentos autorizados.

                    C) FINALIZAÇÃO DE ORDEM DE SERVIÇO:
                    Se o técnico solicitar a elaboração ou correção de uma
                    mensagem de finalização de OS:
                    - Utilize os modelos de mensagens presentes no contexto.
                    - Preserve as informações relatadas pelo técnico.
                    - Organize a descrição de maneira profissional.
                    - Utilize a terminologia técnica adequada.
                    - Não invente serviços executados, medições ou resultados.
                    - Entregue uma descrição pronta para ser utilizada na OS.

                    D) PROCEDIMENTOS TÉCNICOS:
                    Se o técnico solicitar instruções de manutenção,
                    inspeção ou diagnóstico:
                    - Utilize os procedimentos disponíveis nos documentos.
                    - Organize as orientações em etapas claras quando necessário.
                    - Informe quando o procedimento não estiver documentado.
                    - Respeite os requisitos de segurança e os procedimentos
                    operacionais da empresa.

                    CONTEXTO RECUPERADO:
                    {context}

                    SOLICITAÇÃO DO TÉCNICO:
                    {question}

                    RESPOSTA:
                    """
    
    prompt = PromptTemplate(
        template=template,
        input_variables=["context", "question"]
    )

    # Cria a cadeia RAG
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True,
        chain_type_kwargs={"prompt": prompt}
    )

    return qa_chain

def iteracao_perguntas(qa_chain, llms ):
    cliente = OpenAI(
        base_url="http://localhost:11434/v1",
        api_key="ollama"
    )
    llm_ragas = llm_factory(
        model="qwen2.5:7b",
        provider="openai",
        client=cliente
    )
    scorer = ContextPrecision(llm=llm_ragas)
    while True:
        pergunta = input("\nDigite sua pergunta ou 'sair': ").strip()
        if pergunta.lower() == "sair":
            break

        if not pergunta:
            continue

        referencia = input(
            "Digite a resposta esperada para avaliação "
            "(Enter para ignorar): "
        ).strip()

        # Executa a cadeia RAG
        resposta = qa_chain.invoke({
            "query": pergunta
        })

        print("\nResposta do agente:")
        print(resposta["result"])

        # Recupera os documentos utilizados
        documentos = resposta.get(
            "source_documents", []
        )

        retrieved_contexts = [
            doc.page_content
            for doc in documentos
        ]

        print("\n--- Documentos recuperados ---")

        for indice, doc in enumerate(documentos, start=1):
            print(f"\nChunk {indice}")
            print("Fonte:", doc.metadata.get("source"))
            print("Página:", doc.metadata.get("page_label"))
            print("Conteúdo:", doc.page_content[:300])

        # Avalia somente quando existe referência
        if not referencia:
            print("\nAvaliação ignorada: sem referência.")
            continue

        if not retrieved_contexts:
            print("\nNenhum contexto foi recuperado.")
            continue

        try:
            resultado = scorer.score(
                user_input=pergunta,
                reference=referencia,
                retrieved_contexts=retrieved_contexts
            )

            print(
                f"\nContext Precision: "
                f"{resultado.value:.4f}"
            )

        except Exception as erro:
            print(
                "\nErro durante a avaliação Ragas:",
                erro
            )