import { dayIn } from '../domain/dates';

export const today = () => dayIn('America/Sao_Paulo', new Date());
