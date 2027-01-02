# Ponto eletrônico — TOTÓ AUTO CENTER

Sistema web em Node.js 24+ e SQLite. O funcionário entra, escolhe o tipo de batida, confere a localização e a distância da empresa e tira uma foto pela câmera. O servidor registra horário, local, foto e tipo. A conta administrativa gerencia locais, funcionários e horários e gera relatórios individuais em PDF.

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

Os cadastros de locais e funcionários também podem ser feitos pelo painel administrativo após o login. Na área Horários, selecione funcionário e dia, informe entrada, saída e intervalos. Em Relatórios, selecione o mês e clique em Gerar PDF ao lado do funcionário. A geração é ilimitada. O sistema registra a quantidade de gerações por funcionário e mês de referência.

No terminal, associe o ID do local a cada funcionário. Use `employee` para funcionário e `admin` para administrador. As senhas têm no mínimo 12 caracteres e são armazenadas como hash com salt. Horários e intervalos são cadastrados por local e dia da semana.

```sh
npm start
```

Abra http://127.0.0.1:8080. A câmera e o GPS exigem contexto seguro, como HTTPS ou localhost. Para usar em celulares pela rede ou pela internet, publique atrás de HTTPS, configure `NODE_ENV=production` e `PUBLIC_ORIGIN` com a origem HTTPS pública. Autorize a localização no dispositivo e no navegador.

## Recursos e operação

- Após o login, a data e o relógio são sincronizados com o servidor e atualizados em tempo real no fuso do local.
- O navegador solicita GPS e câmera. A tela mostra coordenadas, precisão e distância. O botão **Mostrar mapa** carrega OpenStreetMap após aviso de compartilhamento das coordenadas com o serviço.
- Se GPS ou câmera falharem, o funcionário pode registrar uma exceção com motivo. Ela fica disponível para revisão. Sem coordenadas, o banco usa precisão e distância `-1` para indicar ausência.
- O administrador anexa justificativas PDF de até 5 MB por funcionário e data. Os arquivos ficam restritos ao painel administrativo.
- Ajustes administrativos são gravados separadamente com responsável e motivo. As batidas originais permanecem preservadas. Relatórios mostram originais, ajustes e alertas de sequência para revisão. Os alertas por dia civil podem exigir revisão de jornadas noturnas.
- Cada registro oferece um comprovante PDF para o funcionário e o administrador. A geração de relatórios individuais é ilimitada.
- GPS e câmera enviados pelo navegador podem ser manipulados. A solução não comprova identidade ou presença física.
- Fotos, justificativas e registros ficam no SQLite. Restrinja acesso ao banco e aos backups e defina política de retenção e acesso antes da operação.

## Conformidade trabalhista

Este sistema ainda não foi certificado ou validado como REP-P. Antes de utilizá-lo como registro oficial, valide o enquadramento com a área trabalhista e o responsável técnico. A Portaria 671 prevê requisitos para arquivos fiscais AFD e AEJ, assinaturas eletrônicas, comprovantes e documentação técnica. O PDF atual é um comprovante operacional e o relatório não substitui os arquivos fiscais. O registro no INPI e os certificados e documentos aplicáveis exigem dados e providências do responsável legal. Consulte a [Portaria compilada](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/legislacao/portarias-1/portarias-vigentes-3/WORDPortarian671de8denovembrode2021compilada08.12.20261.pdf) e as [orientações do MTE](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/Perguntas%20e%20Respostas%20REP).

## Backup

Execute `npm run backup` para criar uma cópia consistente do SQLite em `backups/`. O script verifica integridade e referências antes de concluir. Configure `PONTO_BACKUP_DIR` para outro destino protegido. O backup contém dados pessoais. Mantenha uma cópia externa protegida e defina retenção com o responsável.

Na implantação Linux, os arquivos `ponto-backup.service` e `ponto-backup.timer` permitem agendar a cópia diária. Consulte o guia de implantação para ativação e restauração.

## Testes

```sh
npm test
```

Os testes usam bancos temporários e cobrem backup, justificativas, ajustes, comprovantes, exceções, além de cadastro, autenticação, sessão, registro, validação de localização, acesso administrativo, horários, relatórios PDF e rejeição de requisições sem token CSRF. A câmera e a geolocalização de cada dispositivo requerem validação no ambiente de uso.

## Documentação do projeto

O escopo original está em `projeto.md`, `perguntas_sobre_o_projeto.md` e `briefing_ponto_eletronico.pdf`.

## Servidor Linux na rede local

Consulte [deploy/linux/README.md](deploy/linux/README.md) para configurar systemd, Caddy, HTTPS e banco persistente.
