import { PAYMENT_METHODS, type AppConfig, type Product } from './types';

/**
 * Generates a ready-to-use sample parish festival event for one-tap onboarding.
 */
export function createSampleEvent(): { config: AppConfig; products: Product[] } {
  const config: AppConfig = {
    id: 'default',
    initialized: true,
    organizationName: 'Paróquia São José',
    eventName: 'Festa do Padroeiro',
    themeColor: '#1e40af',
    colorMode: 'light',
    categories: ['Salgados', 'Bebidas', 'Doces', 'Fichas'],
    enabledPaymentMethods: [...PAYMENT_METHODS],
  };

  const products: Product[] = [
    {
      id: 'sample-pastel',
      name: 'Pastel de Carne',
      priceCents: 1000,
      category: 'Salgados',
      emoji: '🥟',
      soldOut: false,
      order: 0,
    },
    {
      id: 'sample-espetinho',
      name: 'Espetinho Misto',
      priceCents: 1400,
      category: 'Salgados',
      emoji: '🍢',
      soldOut: false,
      order: 1,
    },
    {
      id: 'sample-cachorro-quente',
      name: 'Cachorro-Quente',
      priceCents: 1200,
      category: 'Salgados',
      emoji: '🌭',
      soldOut: false,
      order: 2,
    },
    {
      id: 'sample-refri',
      name: 'Refrigerante Lata',
      priceCents: 600,
      category: 'Bebidas',
      emoji: '🥤',
      soldOut: false,
      order: 3,
    },
    {
      id: 'sample-agua',
      name: 'Água Mineral',
      priceCents: 400,
      category: 'Bebidas',
      emoji: '💧',
      soldOut: false,
      order: 4,
    },
    {
      id: 'sample-milho',
      name: 'Bolo de Milho',
      priceCents: 700,
      category: 'Doces',
      emoji: '🍰',
      soldOut: false,
      order: 5,
    },
    {
      id: 'sample-canjica',
      name: 'Canjica Quentinha',
      priceCents: 800,
      category: 'Doces',
      emoji: '🥣',
      soldOut: false,
      order: 6,
    },
    {
      id: 'sample-pescaria',
      name: 'Ficha Pescaria',
      priceCents: 500,
      category: 'Fichas',
      emoji: '🎣',
      soldOut: false,
      order: 7,
    },
  ];

  return { config, products };
}
