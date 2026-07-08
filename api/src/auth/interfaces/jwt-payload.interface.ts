// Payload do token — contrato compartilhado: o ws-gateway verifica este JWT
// e lê `tenant_id`, portanto o shape { sub, tenant_id, papel, nome } é fixo.
export interface JwtPayload {
  sub: string;
  tenant_id: string;
  papel: string;
  nome: string;
  iat?: number;
  exp?: number;
}
