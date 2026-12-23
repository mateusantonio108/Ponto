# Ponto eletrônico — TOTÓ AUTO CENTER

Sistema de ponto eletrônico planejado para controlar os horários de chegada, intervalo e saída dos funcionários da empresa e reunir registros por data e horário para consulta e relatório mensal.

## Público e objetivo

Funcionários usam o sistema para registrar presença no local de trabalho. Administradores terão um painel restrito para cadastrar funcionários e local de trabalho, gerar relatórios individuais em PDF e anexar justificativas em PDF.

## Fluxo previsto do funcionário

1. Entrar com login e senha.
2. Iniciar o registro de ponto.
3. Conferir e confirmar a localização apresentada no mapa.
4. Tirar uma foto para registrar a presença no local de trabalho.
5. Consultar a confirmação do registro.

## Prévia navegável

Esta pasta contém a primeira prévia de interface em HTML, CSS e JavaScript, sem instalação de dependências.

1. Abra `index.html` no navegador.
2. Selecione **Explorar fluxo de registro** para experimentar as etapas do funcionário.
3. Autorize a localização quando o navegador solicitar, toque em **Localizar** e confirme para seguir à etapa da foto.
4. Use a câmera ou selecione uma foto; depois, confirme para ver o resumo da prévia.
5. Use **Prévia administrativa** no rodapé para navegar pelas áreas de cadastro, relatórios e justificativas.

Na prévia, a confirmação é local e temporária: não há autenticação real, gravação de ponto no servidor, persistência de cadastros ou envio de arquivos. O mapa é ilustrativo; o briefing ainda não informa o endereço ou raio autorizado.

## Escopo descrito no briefing

- Login de funcionário e acesso administrativo com credenciais.
- Registro de ponto com localização, confirmação e foto.
- Cadastro de funcionário, local de trabalho e credenciais.
- Relatório individual de presença em PDF, com geração limitada a duas vezes por mês.
- Área de justificativas para anexar atestado médico ou justificativa de presença em PDF, associada a funcionário e dia.
- Tela inicial adaptada ao tema claro ou escuro do dispositivo.

## Decisões pendentes

Antes de implementar as regras de produção, ainda precisam ser validados: tipos e ordem das batidas; localização válida e tolerância do GPS; aplicação do limite mensal dos relatórios; análise de justificativas; momento da foto e retenção de dados; permissões, segurança e recuperação de senha; dispositivos e navegadores suportados; acessibilidade, orçamento e responsáveis pela operação.

## Documentos

- [`projeto.md`](projeto.md) — briefing, escopo e critérios de entrega.
- [`perguntas_sobre_o_projeto.md`](perguntas_sobre_o_projeto.md) — respostas e anotações iniciais.
- [`briefing_ponto_eletronico.pdf`](briefing_ponto_eletronico.pdf) — versão em PDF para compartilhar com o cliente.

## Prazo informado

Entrega prevista até **3 de janeiro de 2027**, para início de uso em **4 de janeiro de 2027**.
