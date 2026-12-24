# Criar jogos

Envie um `.html` ou um `.zip` pelo Studio. O jogo roda isolado: não enxerga a conta nem os dados do app.

O objeto `GP` já vem pronto dentro do jogo. Todas as funções devolvem uma Promise.

```js
// Placar: guarda o melhor resultado do jogador (maior é melhor)
const { best, record, rank } = await GP.score(1250);
const { top, mine } = await GP.ranking();

// Arquivos do jogo no aparelho
await GP.files.write('fases/1.json', JSON.stringify(fase));
const fase1 = await GP.files.read('fases/1.json', 'json');
await GP.files.list('fases');
await GP.files.remove('fases/1.json');
await GP.files.download('https://exemplo.com/som.mp3', 'som.mp3');
await GP.info();
```

- `localStorage` funciona e fica salvo por jogo.
- `GP.score` aceita um envio a cada 2 segundos e exige conta. A pontuação vem do código do jogo, então serve para diversão, não para prêmios.
- `screen.orientation.lock('landscape')` gira o aparelho.
