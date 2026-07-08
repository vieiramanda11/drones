// RBAC mínimo: leitor só lê; operador atua em incidentes/laudos; admin tudo.
export enum ValidRoles {
  admin = 'admin',
  operador = 'operador',
  leitor = 'leitor',
}
