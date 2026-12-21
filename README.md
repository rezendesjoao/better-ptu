# Better PTU

Módulo do Foundry VTT 14 para o sistema **Pokemon Tabletop Reunited** (PTR 4.5.0 ou mais novo). Usa as cores, os botões, as abas e as janelas do próprio Foundry, no tema claro e no escuro. O Pokémon aparece nos tipos, nos sprites, na barra de HP e na Pokébola.

## O que muda

- **Ficha do Pokémon:** resumo com gráfico de atributos, golpes em lista com dano já somado, perícias, amizade, efeitos e linha evolutiva.
- **Ficha do treinador:** mochila por bolsos, equipe sempre à vista e um guia do que falta para terminar a ficha.
- **Party Box** (`Shift+P`): equipe e caixas numa janela só. Arraste para trocar de lugar, solte numa aba para mudar de caixa e use a Pokébola para mandar para o campo ou recolher.
- **Assistente de ficha:** o jogador monta o treinador em oito passos, do perfil ao Pokémon inicial e às compras, com as regras já conferidas. A mesma janela guia cada subida de nível: o Mestre dá o nível na ficha ou em **Nível dos treinadores**, e o jogador escolhe o que ganhou.
- **Perícias:** um quadro em que cada clique resolve um lugar do antecedente, com onze antecedentes prontos.
- **Evolução:** a subida de nível do Pokémon vem preenchida com pontos, golpes, habilidades e a nova forma. É conferir e confirmar.
- **Painel de batalha:** golpes, manobras, mochila, talentos, perícias e estágios no canto direito, com a efetividade contra o alvo e, para o Mestre, a chance de captura.
- **Chat:** cartões para ataque, dano, captura, itens, perícias e iniciativa. O dano mostra quanto cada alvo deve levar antes de aplicar.
- **Combate:** vida e tipos de cada participante no rastreador do Foundry.
- **Janelas do PTR:** rolagens, fichas de item, Pokédex, subida de nível, EXP, treino e navegador de compêndios seguem o tema do Foundry.
- **Português:** os textos do PTR aparecem traduzidos. Os textos de regra dos compêndios também; os nomes de golpes, itens e Features continuam em inglês, assim como a Pokédex e o livro de regras.

## Correções de uso

- Remédios, frutas e X-Items perdem uma unidade ao serem usados, com botão para devolver.
- Uma condição que entra duas vezes no mesmo ator perde a cópia.
- O Pokémon que sai da Pokébola no meio de uma luta entra na iniciativa sozinho.
- Depois da captura, o token volta para a Pokébola.
- Trocar um erro por acerto no cartão de dano vale na hora de aplicar.
- A Pokédex carrega também nos mundos em que ninguém salvou os ajustes do navegador de compêndios.

## Instalar

No Foundry, em **Módulos → Instalar módulo**, cole este endereço no campo do manifesto:

```
https://github.com/rezendesjoao/better-ptu/releases/latest/download/module.json
```

Depois ligue o módulo no mundo, em **Gerenciar módulos**. Cada parte pode ser desligada em **Configurações → Better PTU**, e as fichas originais do PTR continuam em **Configurar ficha**.

## Para o Mestre

Jogadores não podem criar tokens, pastas ou atores no Foundry. Nesses casos o módulo pede ao Mestre conectado, que só executa se o jogador for dono do Pokémon ou do treinador. Sem Mestre na mesa, o jogador recebe um aviso.

## Créditos

O sistema [Pokemon Tabletop Reunited](https://github.com/pokemon-tabletop-reunited/ptr1e) é de seus autores, assim como os textos originais que este módulo traduz. Pokémon é marca de Nintendo, Creatures e GAME FREAK. Este módulo é feito por fãs, sem fins lucrativos.
