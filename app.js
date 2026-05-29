const pool = require('./db');
const bcrypt = require('bcrypt');
// Módulo nativo do Node.js para ler o que você digita no terminal
const readline = require('readline');

// Configuração da interface de leitura do terminal
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Função utilitária para transformar as perguntas do terminal em Promises (assíncronas)
const perguntar = (texto) => new Promise((resolve) => rl.question(texto, resolve));

/**
 * RECURSO 1: Cadastro Seguro de Usuário (Mantendo a Confidencialidade)
 */
async function registrarUsuario(nome, email, senhaLimpa) {
    try {
        const saltRounds = 10;
        const senhaHash = await bcrypt.hash(senhaLimpa, saltRounds);
        
        const queryText = `
            INSERT INTO usuarios (nome, email, senha_hash) 
            VALUES ($1, $2, $3) RETURNING id, nome, email;
        `;
        const res = await pool.query(queryText, [nome, email, senhaHash]);
        console.log(`\n🟢 [CADASTRO] Usuário registrado com sucesso: ${res.rows[0].email}`);
        return res.rows[0];
    } catch (err) {
        console.error('🔴 [ERRO CADASTRO]:', err.message);
    }
}

/**
 * RECURSO 2: Criação de Sessão com Tempo Limite (Timeout do slide 9)
 */
async function criarSessao(usuarioId, ip, dispositivo) {
    try {
        const tokenMock = Math.random().toString(36).substring(2) + Date.now().toString(36);
        
        const tempoExpiracao = new Date();
        tempoExpiracao.setMinutes(tempoExpiracao.getMinutes() + 15); // 15 minutos de Timeout

        const queryText = `
            INSERT INTO sessoes_usuario (usuario_id, token_sessao, expira_em, ip_origem, dispositivo)
            VALUES ($1, $2, $3, $4, $5) RETURNING *;
        `;
        const res = await pool.query(queryText, [usuarioId, tokenMock, tempoExpiracao, ip, dispositivo]);
        
        await registrarLog(usuarioId, 'LOGIN_SUCESSO', `Usuário iniciou sessão via dispositivo: ${dispositivo}`);
        
        console.log(`🔑 [SESSÃO] Sessão criada! Timeout de inatividade definido para: ${tempoExpiracao.toLocaleTimeString()}`);
        return res.rows[0];
    } catch (err) {
        console.error('🔴 [ERRO SESSÃO]:', err.message);
    }
}

/**
 * RECURSO 3: Validação da Sessão e Aplicação do Timeout de Inatividade (Slide 9)
 */
async function validarSessao(token) {
    try {
        const queryText = `SELECT * FROM sessoes_usuario WHERE token_sessao = $1 AND ativa = TRUE;`;
        const res = await pool.query(queryText, [token]);

        if (res.rows.length === 0) {
            console.log('🔒 [BLOQUEADO] Sessão inválida ou finalizada.');
            return false;
        }

        const sessao = res.rows[0];
        const agora = new Date();

        if (agora > sessao.expira_em) {
            await pool.query('UPDATE sessoes_usuario SET ativa = FALSE WHERE id = $1', [sessao.id]);
            await registrarLog(sessao.usuario_id, 'TIMEOUT_SESSAO', 'Sessão encerrada e tela bloqueada automaticamente por inatividade.');
            console.log('⏰ [TIMEOUT] O tempo limite de inatividade expirou! Tela de bloqueio ativada.');
            return false;
        }

        console.log('🛡️  [SESSÃO VÁLIDA] Usuário autorizado a continuar navegando.');
        return true;
    } catch (err) {
        console.error('🔴 [ERRO VALIDAÇÃO]:', err.message);
    }
}

/**
 * RECURSO 4: Execução de Ações Sensíveis Mediante Confirmação (Popup Deletar Conta - Slide 9)
 */
async function executarDeletarConta(usuarioId, confirmouNoPopup) {
    try {
        if (!confirmouNoPopup) {
            console.log('⚠️  [AÇÃO CANCELADA] Remoção de conta cancelada pelo usuário no popup de confirmação.');
            return;
        }

        // Registra o log antes de deletar por conta da restrição de Chave Estrangeira
        await registrarLog(usuarioId, 'CONFIRMACAO_DELETAR_CONTA', 'Usuário confirmou o Popup Defensivo e solicitou a exclusão definitiva de sua conta.');

        await pool.query('DELETE FROM usuarios WHERE id = $1', [usuarioId]);
        console.log('🗑️  [DELETADO] Conta excluída e ação registrada no banco de logs com sucesso!');
    } catch (err) {
        console.error('🔴 [ERRO OPERAÇÃO]:', err.message);
    }
}

/**
 * FUNÇÃO AUXILIAR: Gravador de Logs de Auditoria
 */
async function registrarLog(usuarioId, acao, descricao) {
    const queryText = `
        INSERT INTO logs_seguranca (usuario_id, acao, descricao, ip_origem) 
        VALUES ($1, $2, $3, '127.0.0.1');
    `;
    await pool.query(queryText, [usuarioId, acao, descricao]);
}

// =======================================================
// INTERAÇÃO REAL: VOCÊ CRIA O USUÁRIO DIRETO NO TERMINAL
// =======================================================
async function iniciarInteracao() {
    console.log("=== SISTEMA DE SEGURANÇA DA INFORMAÇÃO (INTERATIVO) ===");
    console.log("Digite os dados para realizar o cadastro do usuário:\n");

    // O sistema para e espera você digitar cada informação
    const nome = await perguntar("Digite o seu NOME: ");
    const email = await perguntar("Digite o seu EMAIL: ");
    const senha = await perguntar("Digite a sua SENHA: ");

    if (!nome || !email || !senha) {
        console.log("\n🔴 Erro: Todos os campos são obrigatórios para o cadastro seguro!");
        rl.close();
        await pool.end();
        return;
    }

    // 1. Executa o cadastro com os dados que VOCÊ digitou
    const usuarioCriado = await registrarUsuario(nome, email, senha);
    
    if (usuarioCriado) {
        // 2. Cria a sessão baseado no seu novo usuário
        const sessao = await criarSessao(usuarioCriado.id, "192.168.1.15", "Terminal Interativo VS Code");
        
        // 3. Valida se a sessão está no tempo correto (Timeout de Inatividade)
        await validarSessao(sessao.token_sessao);
        
        console.log("\n-------------------------------------------------------");
        console.log("SIMULAÇÃO DE POPUP DEFENSIVO (Slide 9):");
        const respostaPopup = await perguntar("Deseja deletar a sua conta agora? (Digite 'SIM' para confirmar ou qualquer outra coisa para cancelar): ");
        
        // Se você digitar exatamente SIM (ou sim), o sistema deleta, senão ele cancela a ação de risco.
        const confirmouNoPopup = respostaPopup.trim().toUpperCase() === 'SIM';
        
        // 4. Executa a ação sensível baseada na sua resposta do "Popup"
        await executarDeletarConta(usuarioCriado.id, confirmouNoPopup);
    }
    
    // Encerra as conexões e o terminal de forma limpa
    rl.close();
    await pool.end();
    console.log("\n=== FIM DA EXECUÇÃO ===");
}

// Executa o programa interativo
iniciarInteracao();