# Manual do Usuário — Sentinela

**Monitoramento de espaço aéreo (detecção de drones)**
Guia para uso no dia a dia. Não precisa saber programar. Se algo aqui não bater
com o que você vê na tela, avise — o manual é atualizado a cada novidade.

> **O que o Sentinela faz, em uma frase:** mostra num mapa, em tempo real, os
> drones que sobrevoam a sua área, diz se cada um é **autorizado ou não**, avisa
> a equipe quando algo entra numa zona protegida e guarda tudo como prova.
>
> **O que ele NÃO faz (e por lei não pode, para empresas privadas):** derrubar,
> bloquear ou interferir no drone. Ele **detecta, alerta e documenta** — a ação
> contra o drone é sempre da autoridade pública.

---

## 1. Primeiros passos

### Acessar
1. Abra o endereço do sistema no navegador do computador ou do celular
   (na instalação de demonstração: **http://localhost:3000**).
2. Faça login com seu e-mail e senha.
   - Conta de demonstração: **admin@demo.com** / **demo1234**.
3. Pode "instalar" no celular: o Sentinela é um app web (PWA) — no navegador do
   celular, use "Adicionar à tela de início" e ele abre como um aplicativo.

### Os três perfis (papéis)
Cada pessoa tem um papel, que define o que ela pode fazer:

| Papel | Para quem | Pode |
|---|---|---|
| **Leitor** | Quem só acompanha | Ver o mapa, incidentes, relatórios. Não altera nada. |
| **Operador** | Vigia / sala de monitoramento | Tudo do leitor + reconhecer/encerrar incidentes, gerar laudos, criar zonas e watchlist. |
| **Admin** | Responsável / gestor | Tudo do operador + criar usuários e mexer nas configurações (Config). |

O papel aparece ao lado do seu nome, no canto superior direito.

---

## 2. Glossário rápido (palavras que aparecem na tela)

- **Trilha**: o caminho de um drone detectado — a "bolinha" que anda no mapa e o rastro atrás dela.
- **Selo**: a classificação do drone. **Verde = autorizado**, **vermelho = não autorizado**, **amarelo = desconhecido**.
- **Zona de alerta (geofence)**: uma área que você desenha no mapa. Se um drone entra nela, o sistema alerta.
- **FRZ**: zona de restrição de voo definida por norma (DECEA / ICA 100-40) — ex.: em volta de presídio, refinaria, aeroporto. Aparece em roxo tracejado.
- **Piloto**: quando o drone revela a posição de quem o controla, um ícone 📡 marca o piloto no mapa.
- **SARPAS**: a autorização de voo emitida pelo governo. Se você cadastra a autorização de um drone, ele passa a aparecer como autorizado.
- **ADS-B**: sinal que **aviões e helicópteros** emitem. O Sentinela mostra esse tráfego tripulado no mapa (✈/🚁) só como contexto — não gera alarme.
- **BR-UTM / Remote ID**: o sistema nacional (DECEA) de tráfego de drones. Quando conectado, mostra os drones **autorizados** que voam por perto, "vistos por dentro" do ecossistema oficial.
- **NOTAM**: aviso oficial de uma restrição **temporária** de voo (ex.: uma área fechada por algumas horas). No Sentinela vira uma FRZ que só vale dentro da janela de tempo informada.
- **AISWEB**: portal de informação aeronáutica do DECEA, de onde o sistema importa as áreas restritas (FRZ) e os NOTAMs.
- **Laudo**: um PDF com trajetória, horários e um código de integridade (hash) — pronto para anexar a Boletim de Ocorrência.

---

## 3. Mapa ao vivo (a tela principal)

É o que abre ao entrar. Tudo que voa sobre a área aparece aqui, em tempo real.

### As cores dos drones
- 🟢 **Verde — autorizado**: drone da sua equipe (whitelist), com autorização SARPAS cadastrada, ou confirmado pelo BR-UTM. Normalmente não dispara alarme.
- 🔴 **Vermelho — não autorizado**: está numa zona proibida (FRZ) ou é um reincidente conhecido (blacklist). É o que exige atenção.
- 🟡 **Amarelo — desconhecido**: detectado, mas sem informação suficiente para dizer se pode ou não. Acompanhe.

### Trocar o visual do mapa
No canto superior esquerdo há um seletor: **Ruas**, **Escuro** e **Satélite**.
- **Escuro**: melhor para sala de monitoramento (menos cansativo à noite).
- **Satélite**: mostra o terreno real (telhados, tanques, muros) — ótimo para reconhecer exatamente onde o drone está.
A sua escolha fica salva.

### O painel da direita
- **Trilhas ativas**: lista dos drones no ar agora. Clique num item para o mapa centralizar nele. Cada card mostra modelo, altitude, velocidade, o selo e — quando disponível — "piloto localizado" e emblemas de como o drone foi detectado (triangulada ±Xm, radar, BR-UTM).
- **Alertas recentes**: o que disparou nesta sessão.

### Tráfego tripulado (aviões/helicópteros)
Ícones ✈/🚁 são aeronaves tripuladas de verdade (contexto). Elas **não** geram alarme — servem para a equipe não confundir um helicóptero com um drone.

---

## 4. Quando algo entra numa zona: o incidente

Quando um drone cruza uma zona de alerta de forma não permitida, o sistema:
1. Cria um **incidente** (aparece na aba **Incidentes** e no painel de alertas).
2. Dispara os **alertas** configurados para aquela zona: WhatsApp, e-mail e um **link público** (veja abaixo).

### O que o operador faz
Abra a aba **Incidentes** e clique no incidente para abrir os detalhes. Ali você pode:
- **Reconhecer**: sinaliza que a equipe viu o alerta (evita que continue "em aberto").
- **Encerrar**: fecha o incidente quando a situação terminou.
- **Gerar laudo (PDF)**: cria o documento de evidência (veja a seção 9).
- **Replay do voo**: reveja a trajetória do drone (seção 5).
- Ver **quais alertas saíram** (WhatsApp/e-mail/link) e se foram entregues.

### O link público (compartilhar com a PM)
Cada incidente gera um **link compartilhável**. Quem receber (por exemplo, a
Polícia Militar) abre no celular e vê a **posição do drone ao vivo**, sem precisar
de login e sem acessar mais nada do seu sistema. O link expira em 24 horas.

---

## 5. Replay do voo

Dentro de um incidente, o "Replay do voo" é um mini-mapa com controles de vídeo:
- **▶ / ⏸** para tocar/pausar, uma barra para arrastar no tempo, e velocidade **1× / 4× / 10×**.
- Mostra a trajetória completa, horários e — quando houver — a posição do piloto.
Serve para entender o que aconteceu e para instruir o laudo.

---

## 6. Watchlist (lista branca e lista negra)

Aba **Watchlist**. Serve para o sistema tratar drones conhecidos de forma automática:
- **Whitelist (lista branca)**: drones da casa (inspeção, segurança). Não disparam alarme em zonas que permitem passagem autorizada.
- **Blacklist (lista negra)**: reincidentes. Recebem selo **vermelho** imediatamente.

Para adicionar: escolha o tipo, informe o **serial** do drone e uma nota (quem é / por quê) e clique em **Adicionar**. Fica registrado quem cadastrou e quando.

---

## 7. Zonas de alerta (desenhar no mapa)

Aba **Zonas**. Aqui você cria as áreas que quer proteger:
1. Clique em **"+ Nova zona (desenhar no mapa)"**.
2. **Clique no mapa** para marcar os cantos da área (mínimo 3 pontos).
3. Preencha: **nome**, **severidade** (baixa → crítica), **cooldown** (intervalo mínimo entre alertas repetidos, para não spammar) e se **drone da whitelist passa sem alarme**.
4. Clique em **"Fechar polígono e salvar"**.

As zonas roxas tracejadas (**FRZ**) já vêm prontas por norma e não precisam ser desenhadas.

---

## 8. Outras abas

- **Sensores**: mostra os sensores instalados e se estão **online/offline** (última leitura). Atualiza sozinho.
- **Analytics**: gráficos do período (7/30/90 dias) — voos por dia (com quantos não autorizados), horários de pico, zonas mais violadas, reincidentes, altitudes e por qual método os drones foram detectados. Use para relatório executivo e para ajustar rondas.
- **Rede**: busca um **serial** de drone em toda a base de clientes do sistema (os sites de outros clientes aparecem anonimizados). Serve para saber se um drone que apareceu no seu site já aprontou em outro lugar — o "efeito rede".

---

## 9. O laudo-evidência (e o cruzamento com o SISANT)

O laudo em PDF (gerado no incidente) traz trajetória, horários, identificadores,
os alertas emitidos e um **código SHA-256** que prova que o documento não foi
alterado — pronto para Boletim de Ocorrência e perícia.

Ele também consulta o **SISANT** (cadastro oficial de drones da ANAC, dado aberto):
- Se o drone **está cadastrado**, mostra operador, modelo e validade.
- Se **não está** ("não localizado no SISANT"), o laudo registra isso como
  **possível operação não cadastrada** — um indício de irregularidade a favor da denúncia.

---

## 10. Configurações (apenas admin) — aba **Config**

- **Recursos (feature flags)**: liga/desliga funções por cliente — mapa escuro, mapa satélite, provedor MapTiler, tráfego ADS-B e enriquecimento SISANT. Mudou aqui, muda na hora nas telas.
- **Webhooks**: para integrar com um sistema de alarme central. Cadastre uma URL e o Sentinela envia os eventos (incidente aberto, alerta enviado) assinados digitalmente. O **segredo** do webhook aparece **uma única vez** na criação — copie na hora.
- **Autorizações SARPAS**: cadastre uma autorização (serial do drone + área + período). Enquanto válida, aquele drone naquela área aparece como **autorizado**.
- **Zonas de restrição (FRZ)**: veja as FRZs ativas, remova, ou **importe** um arquivo (GeoJSON) com FRZs oficiais.
- **Sincronização DECEA (AISWEB / NOTAM / SARPAS)**: mostra quantas FRZs e NOTAMs o sistema tem, quando foi a última sincronização e a lista de NOTAMs ativos. O botão **"Sincronizar agora"** busca os dados atualizados do DECEA. *Sem credenciais configuradas no servidor, o sistema usa um conjunto de demonstração — os dados reais exigem a chave da API AISWEB e o acesso à API do SARPAS.*
- **Destinatários de alerta (WhatsApp / e-mail)**: cadastre quem recebe os alertas (números de WhatsApp e e-mails), ligue/desligue cada um, e use **"Enviar alerta de teste"** para conferir se está chegando — sem precisar esperar um incidente real. As credenciais do provedor (WhatsApp Cloud API e servidor de e-mail) ficam no servidor; enquanto não configuradas, os envios aparecem como **"simulado"** (registrados, mas não enviados de fato).

---

## 11. Usar com dados reais (para o admin técnico)

O sistema já roda com um simulador para demonstração, mas dá para plugar dados reais:

- **Tráfego aéreo tripulado real (aviões)**: já ligável via **OpenSky**. No arquivo
  `.env`, use `ADSB_SOURCE=opensky`. Os aviões reais da região passam a aparecer no mapa.
- **Cadastro de drones real (SISANT)**: em Config, ou pela API, importe o CSV oficial de
  [dados.gov.br](https://dados.gov.br/dados/conjuntos-dados/aeronaves-drones-cadastrados).
- **Detecção de drone real**: requer um sensor de rádio (RTL-SDR + antena) rodando um
  decodificador de DJI DroneID/Remote ID, que envia as detecções para o sistema. O caminho
  de entrada já existe; é a única parte que exige hardware.
- **BR-UTM**: quando a empresa for credenciada como USS, o feed oficial de drones
  autorizados substitui o simulador — o sistema já fala esse "idioma" (ASTM F3411).

---

## 12. Perguntas frequentes

**O sistema derruba o drone?** Não. Ele detecta, alerta e documenta. Neutralizar
(bloquear/abater) é proibido para empresas privadas no Brasil — a ação é da autoridade.

**Um alarme não saiu no WhatsApp, apareceu "simulado". Por quê?** Porque os canais
(WhatsApp/e-mail) ainda não foram configurados na instalação. O alerta foi registrado;
só não foi enviado de fato. O admin técnico configura os canais.

**O mapa demora a carregar as primeiras vezes.** Os mapas vêm de servidores públicos e o
primeiro carregamento é mais lento; depois fica rápido.

**Posso usar no celular?** Sim. Funciona no navegador e pode ser adicionado à tela inicial.

---

## Histórico do manual
- **v1 (08/07/2026)**: versão inicial — mapa ao vivo, incidentes, replay, watchlist, zonas,
  sensores, analytics, rede, config (flags/webhooks/SARPAS/FRZ), laudo + SISANT, dados reais.
- **v2 (08/07/2026)**: integração **BR-UTM** (drones autorizados aparecem no mapa com selo verde
  e emblema "BR-UTM"; selagem por correlação de autorização), **importador de FRZ** por GeoJSON
  no Config e nova FRZ do Aeródromo de Viracopos. Correção: a lista de autorizações SARPAS no
  Config agora exibe corretamente os registros cadastrados.
- **v3 (08/07/2026)**: **sincronização com o DECEA** — FRZ permanentes (AISWEB/GeoServer),
  **NOTAMs** como restrições temporárias com janela de validade (respeitadas pelo motor de
  detecção) e planos autorizados do **SARPAS**; painel de status e botão "Sincronizar agora"
  no Config (com modo de demonstração via snapshot quando não há credenciais). **Destinatários
  de alerta** (WhatsApp/e-mail) gerenciáveis com liga/desliga e **botão de teste de envio**.
