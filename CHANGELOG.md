# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versionamento semântico.

## [1.3.0] — 2026-12-21

### Adicionado
- **O Mestre dá nível aos treinadores** pelo botão "Dar nível" na ficha, pelo menu do botão direito na aba de Atores ou pela janela "Nível dos treinadores", que mostra todos, quem ainda está escolhendo e dá nível ao grupo de uma vez.
- O jogador que estava fora recebe as escolhas quando entra.
- A ficha mostra quantas escolhas de nível faltam, com um botão que abre o assistente.

### Alterado
- O botão "Subir de nível" da ficha, que só abria as escolhas, deu lugar aos dois botões acima.
- O HP atual do treinador acompanha o aumento do máximo ao subir de nível.

### Corrigido
- As escolhas de nível abriam na tela do Mestre quando o jogador não tinha personagem definido ou não estava conectado.
- Dar nível a uma ficha pela metade escondia os passos de perfil, inicial e compras do assistente.
- O bônus de nível deixava pegar de novo uma Feature que o treinador já tinha.

## [1.2.0] — 2026-12-21

### Adicionado
- **Textos de regra em português.** Os efeitos de golpes, habilidades, Features, Edges, itens, capacidades, efeitos e ações de espírito aparecem traduzidos na ficha, no chat, nos compêndios e no assistente, inclusive nos itens que já estavam nas fichas. Os nomes continuam em inglês.
- Os itens guardados não mudam: a troca acontece só na tela, e o que a mesa escreveu fica como está. Dá para desligar em "Textos de regra em português".

### Corrigido
- O símbolo de dinheiro dos textos fica visível no tema escuro.

## [1.1.0] — 2026-12-21

### Adicionado
- **Assistente de criação de ficha.** O jogador sem treinador recebe o convite ao entrar, ou usa o botão da aba de Atores, e monta a ficha em oito passos: perfil, perícias, Edges, Features, atributos, Pokémon inicial, compras e conferência. As regras são as do livro do PTR.
- **Quadro de perícias.** Um clique põe a perícia no antecedente, + e − gastam e devolvem Edges, e há onze antecedentes prontos.
- **Subida de nível do treinador** na mesma janela, só com o que falta escolher. Ela abre sozinha para o jogador quando o Mestre dá o nível.
- **Nível e evolução do Pokémon** numa tela já preenchida: pontos no estilo que o jogador vinha usando, golpes novos, habilidades equivalentes e forma evoluída, para confirmar num clique.
- Quem recusou a evolução, ou já tinha o nível, evolui pelo botão "Pode evoluir" da ficha.
- A evolução aparece na tela de todos e no chat.
- Configurações novas: evolução guiada, convite a quem não tem ficha, dinheiro inicial, nível do inicial e janela de nível automática.

### Alterado
- O resto das janelas do PTR segue o tema do Foundry: gerar Pokémon, criar treinador rápido, tabela e editor de tipos, escolha de efeito, organizar a mochila, ajustes do sistema, configurar personagem, painel do Mestre, fim da sessão, detalhes da rolagem e caixas de confirmação.
- Perícias e atributos do treinador rápido ficam numa linha cada, com os botões ao lado do valor.
- O jogador só recebe um Pokémon inicial, no nível definido pelo Mestre.
- Mais textos fixos do PTR em português.

### Corrigido
- **Pré-requisitos de perícia davam sempre "não"** com o Foundry em português, e a janela de nível escondia quase todas as classes.
- Ao evoluir, o Pokémon aprende os golpes que só a nova forma conhece, como manda o livro.
- Verdes e laranjas de aviso ficam legíveis no tema claro.

## [1.0.2] — 2026-12-21

### Corrigido
- As abas do navegador de compêndios piscavam em branco e vermelho a cada clique, com o texto ilegível.
- Os links para efeitos, golpes e outros itens usam as cores de link do Foundry no tema escuro.
- O botão de salvar os ajustes do navegador tinha texto branco sobre fundo claro.

## [1.0.1] — 2026-12-21

### Corrigido
- **A Pokédex do treinador ficava parada em "Loading dex"** nos mundos em que ninguém tinha salvado os ajustes do navegador de compêndios. O erro é do PTR; agora o Mestre grava esses ajustes ao entrar no mundo.
- Na janela de distribuir EXP, o nome dos Pokémon sumia.

### Alterado
- As janelas de subir de nível, dar a EXP do combate, Pokédex e clima também seguem o tema do Foundry.

## [1.0.0] — 2026-12-21

Primeira versão: fichas, Party Box, painel de batalha, chat e combate para o Pokemon Tabletop Reunited, no visual do próprio Foundry e em português.

### Adicionado
- **Fichas** novas de Pokémon e de treinador, com mochila por bolsos e um guia do que falta para terminar a ficha.
- **Party Box** (`Shift+P`) com equipe, caixas com nome e cor, e Centro Pokémon.
- **Pokémon inicial** escolhido pelo próprio jogador, por região.
- **Painel de batalha** no lugar do painel de token do PTR, com a efetividade contra o alvo e, para o Mestre, a chance de captura.
- **Cartões do chat** para ataque, dano, captura, itens, perícias, iniciativa e pouca vida.
- Vida e tipos de cada participante no rastreador de combate.
- Animações de Pokébola no mapa ao mandar para o campo, recolher e capturar.
- Janelas de rolagem, fichas de item, treino e navegador de compêndios do PTR no tema do Foundry.
- Textos do PTR em português.

### Corrigido
- Remédios, frutas e X-Items gastam uma unidade ao serem usados.
- Uma condição que entra duas vezes no mesmo ator perde a cópia.
- Trocar um erro por acerto no cartão de dano vale na hora de aplicar.
- Depois da captura, o token sai do mapa.
