# Plano de Negócios — Plataforma de Monitoramento de Espaço Aéreo (Detecção de Drones)

**Versão 0.1 — julho/2026 · Documento de trabalho**
Codinome do projeto: a definir (sugestões na seção 15)

---

## 1. Sumário executivo

Plataforma SaaS de **consciência situacional do espaço aéreo em baixa altitude**: detecta drones sobrevoando um perímetro protegido, localiza a aeronave (e quando possível o piloto), alerta a equipe de segurança em tempo real, registra tudo como evidência e verifica se o voo é autorizado ou clandestino cruzando com o contexto regulatório brasileiro (SARPAS/SISANT/FRZ).

O modelo é inspirado no AirGuard, da americana AirSight: software hardware-agnóstico que funde dados de múltiplos sensores (Remote ID, RF passivo, RF direcional, radar, câmeras) numa única interface, vendido em camadas ("tiers") que crescem com a necessidade e o orçamento do cliente.

**Por que agora (o "why now" em três frentes):**

1. **Regulatório** — o marco brasileiro inteiro foi refeito nas últimas três semanas: RBAC nº 100 da ANAC (Resolução 805, vigente desde 16/06/2026) substituiu o RBAC-E 94; as novas ICA 100-40 (acesso ao espaço aéreo) e ICA 100-48 (regras UTM) do DECEA entraram em vigor em 01/07/2026. Todo voo agora exige autorização SARPAS, inclusive drones abaixo de 250 g. Pela primeira vez existe uma resposta objetiva para "esse drone podia estar aqui?" — e ninguém construiu ainda o produto que responde isso automaticamente.
2. **Ameaça** — em 28/10/2025, facções usaram drones com granadas contra forças de segurança no Rio (Complexos do Alemão e da Penha), marco do uso ostensivo de drone como arma no país. Antes disso, drones já eram vetores consolidados de contrabando para presídios e de contravigilância de operações policiais. O tema saiu do nicho técnico e virou pauta de governo.
3. **Dinheiro** — o Estado está comprando: o RJ anunciou a aquisição de 80 sistemas antidrone (set/2025); o programa federal Brasil Contra o Crime Organizado (mai/2026) está equipando 138 unidades prisionais prioritárias; projetos de lei sobre drones em segurança pública avançam no Congresso. No privado, infraestrutura crítica, estádios e grandes eventos não têm hoje opção acessível — a oferta nacional (IACIT) é hardware-pesado, foco defesa, ticket de centenas de milhares de reais.

**Tese:** ocupar no Brasil o espaço que o AirSight ocupa nos EUA — a camada de *software* de detecção, acessível ao setor privado e a órgãos menores, detection-only (100% legal para privados), com diferencial defensável de integração regulatória nacional.

**Restrição estrutural que define o produto:** neutralizar drones (jamming, spoofing, abate) é crime para entes privados no Brasil (Lei 9.472/1997; uso de bloqueadores restrito a órgãos como Forças Armadas, GSI, ABIN e segurança pública, conforme Resolução Anatel nº 760). O produto **detecta, alerta, documenta e entrega à autoridade** — nunca interfere.

---

## 2. O problema

Segurança patrimonial no Brasil protege o perímetro terrestre: muros, cercas, câmeras apontadas para o chão, controle de acesso. O espaço aéreo acima do site é um ponto cego completo. Quem sofre com isso hoje:

- **Presídios**: drones entregam celulares, drogas e até armas; filmam a rotina interna para planejar fugas. Operações policiais (ex.: Operação Mavick/RS) já desarticularam redes que importavam drones especificamente para abastecer presídios.
- **Segurança pública**: facções usam drones para vigiar delegacias e batalhões antes de operações (quebra do fator surpresa) e, desde 2024-2025, como vetor de ataque com explosivos.
- **Infraestrutura crítica** (refinarias, hidrelétricas, subestações, portos, datacenters): sobrevoo é vetor de espionagem industrial, mapeamento para furto de cabos/equipamentos e, no limite, sabotagem. A regulação já proíbe sobrevoo dessas áreas — mas ninguém no site sabe quando a proibição é violada.
- **Estádios e grandes eventos**: risco de pânico, arremesso de objetos, filmagem não autorizada (direitos de transmissão) e ataque. Um único incidente para o evento.
- **Aeroportos e heliportos**: drone na aproximação suspende operações; prejuízo direto por hora parada.
- **Corporativo/residencial de alto padrão**: espionagem, paparazzi, invasão de privacidade de executivos e celebridades.

O que existe hoje para esses clientes: (a) nada; (b) soluções militares nacionais (IACIT DroneBlocker) ou importadas (Dedrone, DJI Aeroscope — descontinuado) com ticket e complexidade proibitivos para 95% do mercado; (c) "olhar para cima". Não existe o degrau intermediário: **software acessível, por assinatura, que começa pequeno e cresce**.

---

## 3. Contexto regulatório (resumo operacional)

### 3.1 O lado de quem voa (nossos "alvos de detecção")

| Camada | Órgão | Norma vigente | O que exige |
|---|---|---|---|
| Aeronave e piloto | ANAC | RBAC nº 100 (Res. 805/2026, vigente 16/06/2026) + Res. 806 (≤250 g e aeromodelos) | Categorias por risco (Aberta, Específica, Certificada); cadastro SISANT >250 g; exame online para pilotos; seguro RETA para uso comercial; 30 m de pessoas não anuentes; 120 m de altura na categoria Aberta |
| Espaço aéreo | DECEA | ICA 100-40/2026 (Portaria 2094/DNOR8, vigente 01/07/2026) | Autorização SARPAS para **todo** voo, inclusive <250 g (exceção: recreativo em área destinada, 60 m/300 m); FRZ (zonas de restrição); prazos de antecedência de 30 min a 4+ dias conforme operação |
| Tráfego UTM | DECEA | ICA 100-48/2026 (vigente 01/07/2026) | Zonas UTM (classes U1–U4), provedores de serviço UTM (USS) credenciáveis, ecossistema BR-UTM com Network Remote ID no padrão ASTM F3411-22a |
| Rádio | ANATEL | Lei 9.472/97 + regulamentos | Homologação do equipamento transmissor |
| Civil/penal | — | LGPD, Código Civil, Código Penal | Privacidade, dano, exposição a perigo (art. 261 CP) |

**Fato-chave de produto:** o Broadcast Remote ID **ainda não é obrigatório** no Brasil (o RBAC 100 o prevê sem data; a ICA 100-40 não exige; o BR-UTM ainda não definiu a obrigatoriedade do item 4.4 do ASTM F3411). Implicação: a camada "Remote ID" que é fundacional nos EUA captura menos aqui; compensamos detectando protocolos proprietários (DJI DroneID e similares, que os drones emitem de fábrica) e, principalmente, cruzando detecções com autorizações SARPAS.

### 3.2 O lado de quem monitora (nós e nossos clientes)

- **Detecção passiva (escutar RF, receber broadcasts, radar homologado, câmeras): legal.** É recepção e observação, não interferência.
- **Neutralização (jamming/spoofing/abate): ilegal para privados.** Operar bloqueador sem anuência da Anatel é atividade clandestina de telecomunicações — crime, 2 a 4 anos de detenção (Lei 9.472/97). A Resolução Anatel 760 restringe bloqueadores a órgãos públicos específicos. Destruir drone alheio configura dano e pode configurar atentado contra a segurança de transporte aéreo. **Regra de ouro do produto: nunca oferecer, sugerir ou integrar mitigação ativa para cliente privado.** Para clientes estatais autorizados, a integração com sistemas de mitigação deles é possível — mas fase futura e com parecer jurídico próprio.
- **Sensores ativos (radar) transmitem RF → exigem homologação Anatel** e operação em faixa autorizada. Receptores passivos têm caminho regulatório muito mais simples.
- **LGPD**: posição GPS do piloto e identificadores do drone são dados pessoais (ou quase-identificadores). Base legal provável: legítimo interesse (segurança patrimonial) e/ou obrigação legal para órgãos públicos; exige RIPD (relatório de impacto), política de retenção, trilha de auditoria e minimização. Tratar como requisito de produto, não como burocracia posterior — vira diferencial de venda para grandes contas.

> **Ação obrigatória antes de vender:** parecer jurídico formal (direito aeronáutico + telecom + LGPD) validando: (i) fronteira exata do sensoriamento passivo permitido a privados, inclusive decodificação de protocolos; (ii) tratamento do dado de localização de piloto; (iii) responsabilidade civil por falso negativo (drone que passou sem alerta). Orçar R$ 15–40 mil.

---

## 4. Mercado

### 4.1 Tamanho e dinâmica

Números públicos que dimensionam a atividade de drones no Brasil:

- **133 mil+ drones registrados** no SISANT (e o registro passa a ser necessário na prática até para sub-250 g a partir de jul/2026, o que deve inflar a base).
- **Solicitações de voo no SARPAS**: ~310 mil (2022) → 390 mil+ (2023) → 400 mil+ (2024), com projeção de recorde — sem contar os voos irregulares diários, que são exatamente o nosso alvo.
- A frota irregular/clandestina (drones desbloqueados usados por crime organizado) não aparece em estatística nenhuma — é o mercado da dor.

Dimensionamento do lado comprador (SAM aproximado, contagem de sites — validar):

| Vertical | Universo BR (ordem de grandeza) | Alvo realista 5 anos |
|---|---|---|
| Unidades prisionais | ~1.500 unidades; 138 priorizadas pelo programa federal | 100–200 unidades |
| Estádios (Série A/B + arenas) | ~60–80 relevantes | 20–30 |
| Infra crítica (refinarias, UHEs, subestações-chave, portos, datacenters) | centenas de sites de ~50 grupos econômicos | 80–150 sites |
| Aeroportos/heliportos | 60+ aeroportos comerciais; centenas de heliportos | 15–30 |
| Grandes eventos (locação temporária) | dezenas/ano (Carnaval, festivais, F1, shows) | 20–40 eventos/ano |
| Condomínios/corporativo alto padrão | milhares (cauda longa) | canal de integradores |

Com ticket médio hipotético de R$ 8–20 mil/mês por site (ver seção 8), 150–300 sites ativos representam **ARR de R$ 15–70 milhões** — suficiente para uma empresa relevante sem depender de exportação (que fica como upside: América Latina tem o mesmo vácuo).

### 4.2 Concorrência

| Player | O que é | Força | Fraqueza explorável |
|---|---|---|---|
| **IACIT (DroneBlocker, MUST)** | Nacional, Empresa Estratégica de Defesa; detecção + jamming; clientes: Exército, GSI, G20, COP30; MUST (multissensor + IA, com Finep) entrando em UTM/UAM | Credencial estatal, jamming legalizado p/ governo, tecnologia nacional | Ticket altíssimo, ciclo de defesa, não é SaaS, não atende o privado médio |
| **Dedrone (Axon) e importados** | Líder global de detecção; já teve parceria com IACIT | Tecnologia madura | Preço em dólar, sem contexto regulatório BR, canal fraco no país |
| **DJI Aeroscope** | Sensor DJI descontinuado | Base instalada em alguns órgãos | Morto — sem peças, sem updates, não vê drones não-DJI. **A base instalada dele é lista de leads** (o próprio AirSight faz campanha de trade-in em cima disso) |
| **Integradores de CFTV/segurança eletrônica** | Não têm produto de espaço aéreo | Relação com o cliente final | São **canal**, não concorrente — parceria |
| **"Não fazer nada"** | Status quo | Grátis | Um incidente muda tudo; vendemos com dados do piloto de 30 dias ("olha o que voou sobre você") |

**Posicionamento:** "a camada de software do espaço aéreo" — hardware-agnóstico, assinatura mensal, começa com um sensor e cresce; único com verificação de autorização SARPAS e evidência pronta para BO/perícia.

---

## 5. Personas

1. **Diretor de segurança de infraestrutura crítica** ("Ricardo, 48, ex-PM, gerencia 12 sites"). Dor: auditoria/compliance apontou risco aéreo; não tem visibilidade nem verba de defesa. Compra: piloto de 30 dias num site, relatório executivo, expansão por site. Decide com: gerente de riscos + jurídico (LGPD).
2. **Diretor de unidade prisional / secretaria estadual** ("Sec. Adm. Penitenciária"). Dor: arremessos e entregas por drone, cobrança de CPI/imprensa. Compra: via edital ou adesão a ata; precisa de evidência forense e integração com sala de monitoramento. Ciclo longo, ticket alto, referência poderosa.
3. **Gerente de operações de arena/evento** ("Paula, head de operações de estádio"). Dor: exigência de liga/seguradora, risco de interrupção de partida. Compra: assinatura anual + reforço em dias de jogo; adora o modo "evento" portátil.
4. **Integrador de segurança eletrônica** (canal). Dor: cliente pede solução aérea e ele não tem o que vender. Compra: revenda com margem, instala e faz o L1 de suporte; nós damos o software, o treinamento e o kit.
5. **Órgão de segurança pública** (usuário dos alertas, mesmo quando não é o comprador). Recebe o link de alerta compartilhado com posição do drone e do piloto — cada acionamento bem-sucedido vira case.

---

## 6. Produto

### 6.1 Visão

"Um mapa vivo do seu céu": tudo que voa sobre o perímetro aparece em tempo real, com identidade, trajetória, posição do piloto quando disponível e um selo — **autorizado / não autorizado / desconhecido**. Quando algo cruza uma zona de alerta, as pessoas certas sabem em segundos, e tudo fica gravado como evidência utilizável.

### 6.2 Mapa de features (paridade AirGuard + diferenciais BR)

**Núcleo (MVP):**
- Mapa em tempo real: posição do drone, altitude, velocidade, marca/modelo quando identificável, trilha do voo; posição do piloto/base quando o protocolo expõe (Remote ID e DJI DroneID expõem).
- Zonas de alerta (geofences) ilimitadas com regras próprias por zona.
- Alertas em tempo real: push (app/PWA), e-mail e **WhatsApp** (canal que o AirSight não tem e que no Brasil é o que funciona), com link compartilhável para não-usuários (ex.: PM local) contendo posição ao vivo.
- Histórico de voos com replay (play/pause/velocidade) e exportação de evidência: PDF-laudo com trajetória, horários, identificadores, hash de integridade — formatado para anexar a Boletim de Ocorrência.
- Whitelist/blacklist com atribuição de autor, notas e auditoria (drone da equipe de inspeção não alarma; reincidente alarma mais alto).
- Gestão de usuários, papéis e multi-site.

**Diferenciais Brasil (fosso competitivo):**
- **Selo "voo autorizado?"**: cruzamento da detecção com autorizações SARPAS/NOTAM da área e, futuramente, com o BR-UTM (Network Remote ID, ASTM F3411). v1: base de FRZs e regras da ICA 100-40 embutida ("este ponto é FRZ de presídio — voo proibido"); v2: correlação com plano de voo autorizado.
- **Laudo-evidência BR**: relatório pronto para BO e perícia, com cadeia de custódia (hash, carimbo de tempo).
- **LGPD by design**: retenção configurável, mascaramento de dado de piloto por papel, RIPD modelo entregue ao cliente — argumento de venda para jurídico de grande conta.
- **Modo evento**: kit portátil + licença temporária (dia/semana) para shows, jogos e operações.

**Camadas seguintes (paridade com AirSight, pós-MVP):**
- Analytics: zonas quentes, horários de pico, reincidência, altitudes médias — insumo para SOPs do cliente.
- Rede nacional: busca expandida de um drone em toda a base de clientes + heatmap de reincidentes (efeito de rede: cada cliente novo torna o produto melhor para todos).
- Integração com câmeras PTZ (cueing automático pela posição do drone) e VMS (Milestone, Digifort, Intelbras).
- ADS-B para exibir tráfego tripulado (aviões/helicópteros) no mesmo mapa.
- Radar como camada premium (drones "dark", sem RF), com classificação por IA e verificação humana.
- Monitoramento gerenciado 24/7 (SOC próprio ou parceiro) no tier topo.
- APIs REST/webhooks para alarme central e gestão de incidentes.

**Nunca no produto:** qualquer função de interferência/mitigação para cliente privado.

### 6.3 Tiers (espelhando o modelo AirSight, adaptado)

| Tier | Sensores | Para quem | O que entrega |
|---|---|---|---|
| **1 — Detecta** | 1 receptor passivo (Remote ID + DJI DroneID + protocolos comuns) | Entrada; condomínios, sites únicos | Mapa, alertas, histórico, selo de autorização |
| **2 — Localiza** | + RF direcional (2–3 sensores, triangulação) | Infra crítica, presídios | Posição precisa de drone e piloto, cobertura ampliada |
| **3 — Total** | + radar + câmera PTZ + monitoramento 24/7 | Aeroportos, estatais, arenas | Cobertura de drones sem RF, verificação visual, SLA |
| **Evento** | Kit portátil por período | Eventos, operações | Tudo do tier 2 em modo temporário |

---

## 7. Modelo de negócio

- **Receita recorrente (núcleo):** assinatura SaaS por site/mês, com hardware em **comodato** embutido na mensalidade (elimina CAPEX do cliente, mantém a propriedade e o lock-in do sensor conosco, e simplifica upgrade).
- **Setup/instalação:** taxa única por site (survey, instalação, calibração, treinamento).
- **Serviços:** monitoramento 24/7 (tier 3), relatórios de inteligência trimestrais, modo evento (diária/semanal).
- **Canal:** integradores revendem com desconto de 20–30% e fazem instalação/L1.
- **B2G:** licitações e atas de registro de preço; precificação por unidade prisional/site com contrato 24–36 meses.

### 8. Precificação (hipóteses a validar em piloto)

| Item | Faixa hipotética |
|---|---|
| Tier 1 | R$ 2.500–5.000/mês por site |
| Tier 2 | R$ 8.000–15.000/mês por site |
| Tier 3 | R$ 25.000–60.000/mês por site |
| Setup | R$ 5.000–30.000 conforme tier |
| Modo evento | R$ 3.000–10.000/dia de operação |

Racional: tier 2 precisa custar uma fração do incidente que evita e do concorrente militar (que começa nas centenas de milhares em CAPEX). Referência de mercado: players internacionais operam contratos anuais de dezenas de milhares de dólares por site; a âncora "custa menos que dois vigilantes noturnos" funciona para o tier 1–2.

**Unit economics direcionais (validar):** hardware do kit tier 1 estimado em R$ 3–8 mil (ver doc de arquitetura) → payback do hardware em 1–3 mensalidades; margem bruta alvo do SaaS ≥ 70% no tier 1–2; tier 3 é margem menor (radar caro) mas ticket e retenção altíssimos.

---

## 9. Go-to-market

**Fase 0 — Prova (mês 0–4):** 2–3 pilotos gratuitos/simbólicos com sensor tier 1 em sites amigos (1 infra crítica, 1 condomínio industrial, 1 evento). Objetivo: dados reais ("47 voos detectados em 30 dias, 9 sem autorização aparente") — esse relatório é a máquina de vendas, exatamente como o pilot demo de 30 dias do AirSight.
**Fase 1 — Primeiras receitas (mês 4–12):** converter pilotos; prospecção direta em infra crítica e arenas; presença em ISC Brasil, LAAD, DroneShow; 1 parceria com integrador regional; iniciar relacionamento com uma secretaria estadual (ciclo longo, começar cedo).
**Fase 2 — Escala (ano 2):** rede de integradores; primeira ata/edital B2G; lançar analytics + rede nacional; explorar credenciamento como USS no BR-UTM (posição estratégica: quem está dentro do ecossistema UTM vê o tráfego autorizado por dentro).
**Fase 3 — Expansão (ano 3+):** monitoramento 24/7, radar, LatAm.

---

## 10. Roadmap de produto (resumo; detalhe técnico no doc de arquitetura)

- **v0 (mês 0–3):** sensor tier 1 + ingestão + mapa em tempo real + alertas WhatsApp/push + histórico/replay + geofences + FRZs embutidas. Um site, um tenant.
- **v1 (mês 4–7):** multi-tenant/multi-site, whitelist/blacklist, laudo-evidência com hash, gestão de papéis, modo evento, onboarding de integrador.
- **v2 (mês 8–14):** triangulação (RF direcional), analytics, API/webhooks, integração PTZ/VMS, ADS-B, correlação SARPAS assistida.
- **v3 (ano 2):** rede nacional/busca expandida, radar, 24/7, USS/BR-UTM.

---

## 11. Time mínimo e parcerias

- **Fundadores/early:** 1 produto+software (você), 1 pessoa forte de RF/hardware embarcado (sócio ou contratado-chave — é o risco técnico nº 1), 1 comercial com trânsito em segurança corporativa/B2G (pode ser advisor com equity no início).
- **Parcerias:** escritório jurídico aeronáutico/telecom; 1–2 integradores regionais; fabricante/importador de sensores (plano B de hardware); universidade/ITA-CTA para credibilidade técnica (opcional).
- **Fomento:** FINEP/FAPs (a IACIT desenvolveu o MUST com FINEP — o edital de segurança pública e o de IA são aderentes), Programa Centelha/estadual para o começo.

---

## 12. Riscos e mitigações

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| Decodificação RF (DJI muda protocolo/criptografa) | Média | Alto | Arquitetura hardware-agnóstica: suportar sensores comerciais de terceiros via API desde o v1; acompanhar projetos open-source; diversificar camadas (Remote ID cresce com o tempo) |
| Homologação Anatel de sensores ativos (radar) | Média | Médio | Radar só no tier 3/fase 3; começar 100% passivo; usar radar já homologado de parceiro |
| IACIT/importados descendo de mercado | Média | Médio | Velocidade + SaaS + preço + contexto BR (SARPAS/LGPD); eles são hardware-first, nós somos software-first |
| Ciclo B2G longo/travado | Alta | Médio | B2G é a fase 2, não a 1; privado financia a travessia |
| Falso negativo com incidente no cliente | Baixa | Alto | Contrato claro (ferramenta de consciência situacional, não garantia); tiers explicam cobertura; seguro E&O |
| LGPD/questionamento sobre rastrear piloto | Média | Médio | Parecer prévio, RIPD, minimização, retenção curta padrão |
| Câmbio/importação de hardware | Alta | Médio | Comodato dilui; BOM com componentes de prateleira; nacionalizar montagem cedo |
| Obrigatoriedade de Remote ID demorar | Alta | Baixo | O produto não depende dela (DJI DroneID + SARPAS); quando vier, é vento a favor |

---

## 13. Projeção financeira simplificada (cenário base — todas as premissas são hipóteses)

Premissas: ticket médio ponderado R$ 9 mil/mês/site; churn baixo (contrato 12m+); custo de hardware tier 1–2 médio R$ 12 mil/site amortizado; equipe enxuta ano 1 (4–6 pessoas).

| | Ano 1 | Ano 2 | Ano 3 |
|---|---|---|---|
| Sites ativos (fim do ano) | 8–12 | 30–45 | 80–120 |
| ARR (fim do ano) | R$ 0,9–1,3 mi | R$ 3,2–4,9 mi | R$ 8,6–13 mi |
| Receita de setup/eventos | R$ 150–300 k | R$ 0,5–1 mi | R$ 1–2 mi |
| Equipe | 4–6 | 10–14 | 20–28 |
| Caixa necessário até breakeven | **R$ 1,5–2,5 mi** (18–24 meses) — via receita antecipada de pilotos + fomento + anjo/pré-seed | | |

Sensibilidade: o número que mais move o modelo é a taxa de conversão piloto→contrato (alvo ≥ 50%) e o ticket do tier 2. Um único contrato estadual prisional (20+ unidades) dobra o ano.

---

## 14. Validação — o que provar antes de escalar (próximos 90 dias)

1. **Técnica:** kit v0 detecta e localiza, em campo, os 5 modelos DJI mais vendidos + 2 com Remote ID nativo, a ≥ 1 km, com posição de piloto quando o protocolo expõe. (Critério de aceite do MVP.)
2. **Jurídica:** parecer formal sobre sensoriamento passivo + LGPD do dado de piloto.
3. **Comercial:** 3 cartas de intenção de piloto pago (ou gratuito com compromisso de conversão) em 2 verticais diferentes.
4. **Preço:** 15 entrevistas de descoberta com personas 1–3 testando as faixas da seção 8.

---

## 15. Apêndice

**Sugestões de nome (verificar INPI/domínio):** *Vigia Aéreo*, *Sentinela*, *CéuLimpo*, *Zenite*, *Sobrevoo*. Critério: soar segurança sem soar militar; funcionar em edital e em pitch.

**Fontes principais:** ANAC — Resolução 805/2026 (RBAC 100) e Resolução 806/2026; notícia oficial ANAC 16/06/2026 (gov.br/anac); DECEA — ICA 100-40/2026 (Portaria 2094/DNOR8) e ICA 100-48/2026 (Portaria 2093/DNOR8), publicações.decea.mil.br; documentação BR-UTM (servicos2.decea.mil.br/br-utm); Anatel — Lei 9.472/97, Resolução 760, notícias de fiscalização (gov.br/anatel); MJSP — Programa Brasil Contra o Crime Organizado (gov.br/mj); cobertura de imprensa: Gazeta do Povo (sistemas antidrone RJ), The Conversation (verticalização do conflito urbano), Agência Câmara (PL drones segurança pública); AirSight — airsight.com (AirGuard, hardware layers, knowledge hub); IACIT — iacit.com.br (DroneBlocker, MUST).

*Documento de trabalho — números marcados como hipótese exigem validação de campo. Nada aqui constitui aconselhamento jurídico.*
