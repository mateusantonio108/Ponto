# Ponto eletrônico — TOTÓ AUTO CENTER

Sistema web em Node.js 24+ e SQLite. O funcionário entra, escolhe o tipo de batida, confirma as coordenadas e a distância da empresa e tira uma foto pela câmera. O servidor registra horário, local, foto e tipo. A conta administrativa gerencia locais, funcionários e horários e gera relatórios individuais em PDF.

## Configuração

1. Se necessário, copie `.env.example` para `.env` para configurar a hospedagem.
2. A geolocalização usa a API nativa do navegador e não exige chave de serviço externo.
3. Cadastre o local e os usuários pelo terminal. Informe as coordenadas reais da empresa e o raio em metros.

```sh
npm run db -- init
npm run db -- local
npm run db -- usuario
npm run db -- horario
npm run db -- listar
```

Os cadastros de locais e funcionários também podem ser feitos pelo painel administrativo após o login. Na área Horários, selecione funcionário e dia, informe entrada, saída e intervalos. Em Relatórios, selecione o mês e clique em Gerar PDF ao lado do funcionário. O limite adotado é de duas gerações por funcionário e mês de referência.

No terminal, associe o ID do local a cada funcionário. Use `employee` para funcionário e `admin` para administrador. As senhas têm no mínimo 12 caracteres e são armazenadas como hash com salt. Horários e intervalos são cadastrados por local e dia da semana.

```sh
npm start
```

Abra http://127.0.0.1:8080. A câmera e o GPS exigem contexto seguro, como HTTPS ou localhost. Para usar em celulares pela rede ou pela internet, publique atrás de HTTPS, configure `NODE_ENV=production` e `PUBLIC_ORIGIN` com a origem HTTPS pública. Autorize a localização no dispositivo e no navegador.

## Comportamento e limites

- A Geolocation API do navegador fornece coordenadas e precisão com permissão do dispositivo. A interface calcula a distância até o local cadastrado e o servidor a valida novamente. A tela exibe os dados de localização sem mapa ou serviço externo.
- A interface não oferece seleção de arquivos. A foto é capturada com `getUserMedia` e enviada ao servidor ao confirmar.
- O servidor verifica o raio do local, rejeita precisão informada superior ao raio e usa seu próprio relógio. GPS e câmera enviados pelo navegador podem ser manipulados por um cliente malicioso. A solução não comprova identidade ou presença física.
- A ordem das batidas ainda não é imposta. O horário de funcionamento é armazenado para uso posterior nas regras de jornada.
- Fotos e registros ficam em `data/ponto.sqlite`. Restrinja o acesso ao arquivo e aos backups e defina regras de retenção antes do uso real.
- Justificativas e correções de batidas seguem pendentes.

## Testes

```sh
npm test
```

Os testes usam bancos temporários e cobrem cadastro, autenticação, sessão, registro, validação de localização, acesso administrativo, horários, relatórios PDF e rejeição de requisições sem token CSRF. A câmera e a geolocalização de cada dispositivo requerem validação no ambiente de uso.

## Documentação do projeto

O escopo original está em `projeto.md`, `perguntas_sobre_o_projeto.md` e `briefing_ponto_eletronico.pdf`.
