> Atualização de escopo: a geração de relatórios individuais é ilimitada. As referências ao limite de duas gerações abaixo pertencem ao briefing original.

# Ponto eletrônico

## Briefing

### Contexto e objetivo

Será criado um sistema de ponto eletrônico para o TOTÓ AUTO CENTER. O objetivo é controlar os horários de chegada, intervalo e saída dos funcionários e gerar relatórios mensais com as datas e os horários registrados.

### Público e contexto de uso

O público principal são os funcionários da empresa, que acessarão o sistema para registrar o ponto. Um administrador terá acesso a um painel restrito para gerenciar cadastros, relatórios e justificativas.

### Fluxo do funcionário

1. O funcionário acessa a página inicial e entra com seu login e senha.
2. Após o login, seleciona o botão para registrar o ponto.
3. O sistema mostra a localização do funcionário no mapa para confirmação.
4. Depois de confirmar a localização, o funcionário segue para uma página que tira uma foto e registra sua presença no local de trabalho.

O resultado esperado dessa ação é um registro de presença associado a uma data, horário e local, com foto. A fonte descreve chegada, intervalo e saída como horários a controlar; a sequência exata de batidas e a forma de registrar cada tipo de horário ainda precisam ser definidas.

### Painel administrativo

O acesso ao painel será protegido por login e senha de administrador. O painel deverá oferecer:

- **Cadastro:** cadastrar funcionários, localização do trabalho e login e senha dos funcionários.
- **Relatórios:** gerar um relatório PDF de presença por funcionário, individualmente. A geração poderá ocorrer duas vezes por mês.
- **Justificativas:** exibir os nomes dos funcionários e permitir anexar um PDF, como atestado médico ou justificativa de presença referente a um dia.

### Escopo da primeira versão

**Requisitos informados:**

- Todas as funcionalidades descritas devem estar prontas na primeira entrega.
- Deve haver autenticação de funcionário e acesso administrativo restrito.
- O registro de ponto deve incluir confirmação de localização no mapa e captura de foto.
- Deve ser possível cadastrar funcionários, localização de trabalho e credenciais.
- Deve ser possível gerar relatórios individuais em PDF, com limite de duas gerações por mês.
- Deve ser possível anexar PDFs de justificativas associados aos funcionários e a um dia.
- O sistema deve controlar chegada, intervalo e saída e apresentar os registros por data e horário.

**Preferência visual:**

- Interface simplista.
- A tela inicial deve acompanhar o tema claro ou escuro configurado no celular.

**Materiais e conteúdo:**

- O conteúdo inicial conhecido inclui a tela de login, o fluxo de registro de ponto e as áreas administrativas de cadastro, relatório e justificativa.
- Não foram fornecidos logotipo, paleta de cores, textos finais de interface ou referências visuais específicas.

### Prazo, integrações e responsáveis

- **Prazo informado:** entregar até 3 de janeiro de 2027, para iniciar o uso em 4 de janeiro de 2027.
- **Cliente:** TOTÓ AUTO CENTER.
- Não foram informados responsáveis individuais, orçamento, plataforma de hospedagem ou integrações externas.

### Decisões em aberto

- Como serão definidos os horários e tipos de batida (chegada, início/fim de intervalo e saída), e como lidar com batidas incompletas ou corrigidas.
- Qual será o raio/localização válida do trabalho e o comportamento quando o GPS estiver indisponível ou impreciso.
- Em que momento a foto será capturada, quais dispositivos serão suportados e por quanto tempo fotos e registros serão mantidos.
- Como funcionará o limite de duas gerações mensais de relatórios: por funcionário, por administrador ou por empresa; e se uma nova geração substitui a anterior.
- Como justificativas serão analisadas, aprovadas ou recusadas e vinculadas a cada registro.
- Quais permissões administrativas existirão além do acesso geral ao painel.
- Requisitos de privacidade, segurança, retenção de dados e recuperação de senha.
- Tecnologias, navegadores/dispositivos suportados, acessibilidade, orçamento e responsáveis pela operação não foram especificados.

## Critérios observáveis de entrega

- Um funcionário consegue entrar com suas credenciais e acessar o fluxo de registro.
- O fluxo apresenta a localização em mapa, permite confirmá-la e então captura uma foto para registrar presença no local.
- Os registros permitem consultar datas e horários relativos à chegada, intervalo e saída.
- Um administrador autenticado consegue cadastrar funcionário, localização de trabalho e credenciais.
- O administrador consegue gerar um PDF individual de presença e o sistema respeita o limite mensal de duas gerações conforme a regra a definir.
- O administrador consegue localizar um funcionário e anexar uma justificativa PDF referente a um dia.
- A tela inicial acompanha o tema claro/escuro do dispositivo.
- As funcionalidades descritas estão disponíveis para a entrega prevista até 3 de janeiro de 2027.

## Perguntas que ainda podem mudar o desenvolvimento

1. Quais batidas compõem um dia de trabalho e qual ordem o sistema deve exigir?
2. Qual endereço/coordenada e raio serão usados para validar o local de trabalho?
3. Como se aplica o limite de duas gerações de relatório por mês?
4. Quem analisa justificativas e quais estados (por exemplo, pendente ou aprovada) são necessários?
5. Quais são as regras de retenção e acesso para fotos, registros de ponto e atestados?
6. Quais dispositivos e navegadores precisam ser suportados, e há requisitos de acessibilidade ou orçamento?
7. Quem será responsável por administrar contas, configurar o local e operar o sistema?
