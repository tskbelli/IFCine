import 'dotenv/config';
import { configuracaoEmail, enviarEmail } from '../services/email.js';

try {
    const config = configuracaoEmail();
    await enviarEmail(config.remetente, 'Teste de envio - IFCine', 'A Gmail API recebeu a mensagem de teste do IFCine.', { config });
    console.log('Mensagem de teste aceita pela Gmail API. Confira sua caixa de entrada e o spam.');
} catch (erro) {
    console.error('Falha no envio:', erro.message);
    process.exitCode = 1;
}
