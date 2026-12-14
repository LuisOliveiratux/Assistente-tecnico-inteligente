import os
import xml.etree.ElementTree as ET
import re
from shapely.geometry import Point, LineString
from collections import Counter

path = "/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/postgis-estudos/Redes em kml"
elementos_rede = []

def criar_geometria(tipo, coordenadas):
    if tipo == "POINT":
        return Point(coordenadas[0])

    elif tipo == "LINESTRING":
        return LineString(coordenadas)
    print(f"Tipo de geometria desconhecido: {tipo}")
    return None

def extrair_coordenadas(texto):

    coordenadas = []

    if not texto:
        return coordenadas

    for trecho in texto.strip().split():

        valores = trecho.split(",")

        longitude = float(valores[0])
        latitude = float(valores[1])

        coordenadas.append(
            (longitude, latitude)
        )
    print(f"Coordenadas extraídas: {coordenadas}")
    return coordenadas

def classificar_elemento(nome, geometria):

    nome = nome.upper().strip()

    if geometria == "POINT":

        if re.search(r"_(?:CT|CTO)\d+", nome):
            return "CTO"

        elif re.search(r"_CD", nome):
            return "CEO"
        elif re.search(r"_EM", nome):
            return "CEO"
        elif "POP" in nome:
            return "POP"

        else:
            return "DESCONHECIDO"

    elif geometria == "LINESTRING":
        if re.search(r"_DT", nome):
            return "CABO"
        elif re.search(r"_AL", nome):
            return "CABO"
        else:
            return "DESCONHECIDO"
    print(f"Geometria desconhecida: {geometria}")
    return "DESCONHECIDO"

ns = {
    "kml": "http://www.opengis.net/kml/2.2"
}

for nome_arquivo in os.listdir(path):
    if nome_arquivo.endswith(".kml"):
        tree = ET.parse(f"{path}/{nome_arquivo}")
        root = tree.getroot()



pastas = root.findall(".//kml:Folder", ns)

for pasta in pastas:

    nome_pasta = pasta.findtext("kml:name", namespaces=ns)

    print(f"\nPASTA: {nome_pasta}")

    elementos = pasta.findall("kml:Placemark", ns)

    for elemento in elementos:

        nome = elemento.findtext(
            "kml:name",
            namespaces=ns
        )

        ponto = elemento.find("kml:Point", ns)
        linha = elemento.find("kml:LineString", ns)

        if ponto is not None:
            tipo = "POINT"

        elif linha is not None:
            tipo = "LINESTRING"

        else:
            tipo = "OUTRO"
        
        print(f"Nome: {nome} | Tipo: {tipo}")
        classificar_elemento(nome, tipo)
        if ponto is not None:
            coordenadas = ponto.findtext(
                "kml:coordinates",
                namespaces=ns
            )

        elif linha is not None:
            coordenadas = linha.findtext(
                "kml:coordinates",
                namespaces=ns
            )

        else:
            coordenadas = None

        extrair_coordenadas(coordenadas)
        registro = {
            "nome": nome,
            "ramal": nome_pasta,
            "tipo": classificar_elemento(nome, tipo),
            "tipo_geometria": tipo,
            "coordenadas": coordenadas
        }
        elementos_rede.append(registro)

# print(f"\nElementos da rede: {elementos_rede}")
ctos = [
    e for e in elementos_rede
    if e["tipo"] == "CTO"
]

ceos = [
    e for e in elementos_rede
    if e["tipo"] == "CEO"
]

cabos = [
    e for e in elementos_rede
    if e["tipo"] == "CABO"
]

cordoalhas = [
    e for e in elementos_rede
    if e["tipo"] == "CORDOALHA"
]

pops = [
    e for e in elementos_rede
    if e["tipo"] == "POP"
]

desconhecidos = [
    e for e in elementos_rede
    if e["tipo"] == "DESCONHECIDO"
]


contagem = Counter(
    e["tipo"] for e in elementos_rede
)

for tipo, quantidade in contagem.items():
    print(f"{tipo}: {quantidade}")

print(f"Total: {len(elementos_rede)}")
for elemento in desconhecidos:
    if elemento["tipo_geometria"] in ["POINT", "LINESTRING"]:
        print(
            elemento["nome"],
            elemento["tipo_geometria"]
        )