import { BadRequestException, Injectable } from '@nestjs/common';

@Injectable()
export class CnpjValidationService {
  /**
   * Validates a CNPJ against the Brasil API (Receita Federal).
   * Throws BadRequestException when the CNPJ is invalid or the lookup fails.
   */
  async validate(cnpj: string): Promise<void> {
    const cleanCnpj = (cnpj || '').replace(/\D/g, '');
    try {
      const res = await fetch(
        `https://brasilapi.com.br/api/cnpj/v1/${cleanCnpj}`,
        {
          headers: { 'User-Agent': 'HubbVagas/1.0' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!res.ok) {
        throw new BadRequestException(
          'CNPJ inválido ou inexistente na Receita Federal',
        );
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'Falha ao consultar CNPJ. Tente novamente mais tarde.',
      );
    }
  }
}
