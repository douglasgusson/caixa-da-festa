import {
  isPaymentMethod,
  PAYMENT_METHODS,
  type AppConfig,
  type PaymentMethod,
  type Product,
  type SharePayload,
  type ValidationResult,
} from './types';

const PIN_REGEX = /^\d{4}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Checks whether a PIN string is a valid 4-digit numeric code.
 */
export function isValidPin(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

/**
 * Checks whether a color string is a 6-digit hex color (#RRGGBB).
 */
export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color);
}

/**
 * Validates product fields before saving or importing.
 */
export function validateProductInput(
  input: Partial<Product>,
): ValidationResult<Omit<Product, 'id' | 'order'> & { id?: string; order?: number }> {
  const errors: string[] = [];
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const category = typeof input.category === 'string' ? input.category.trim() : '';
  const priceCents = input.priceCents;

  if (!name) {
    errors.push('Nome do produto é obrigatório.');
  }
  if (typeof priceCents !== 'number' || !Number.isInteger(priceCents) || priceCents <= 0) {
    errors.push('Preço do produto deve ser maior que zero.');
  }
  if (!category) {
    errors.push('Categoria do produto é obrigatória.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : undefined,
      name,
      priceCents: priceCents as number,
      category,
      emoji: typeof input.emoji === 'string' && input.emoji.trim() ? input.emoji.trim() : undefined,
      soldOut: Boolean(input.soldOut),
      order: typeof input.order === 'number' && Number.isInteger(input.order) ? input.order : undefined,
    },
  };
}

/**
 * Validates white-label event configuration fields.
 */
export function validateAppConfigInput(
  input: Partial<Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>>,
): ValidationResult<Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>> {
  const errors: string[] = [];

  const organizationName =
    typeof input.organizationName === 'string' ? input.organizationName.trim() : '';
  const eventName = typeof input.eventName === 'string' ? input.eventName.trim() : '';
  const themeColor = typeof input.themeColor === 'string' ? input.themeColor.trim() : '';

  if (!organizationName) {
    errors.push('Nome da igreja ou instituição é obrigatório.');
  }
  if (!eventName) {
    errors.push('Nome do evento é obrigatório.');
  }
  if (!isValidHexColor(themeColor)) {
    errors.push('Cor do tema deve ser um hexadecimal válido (#RRGGBB).');
  }

  let adminPin: string | undefined;
  if (input.adminPin !== undefined && input.adminPin !== '') {
    if (typeof input.adminPin !== 'string' || !isValidPin(input.adminPin)) {
      errors.push('PIN administrativo deve conter exatamente 4 dígitos numéricos.');
    } else {
      adminPin = input.adminPin;
    }
  }

  const rawCategories = Array.isArray(input.categories) ? input.categories : [];
  const categories = Array.from(
    new Set(
      rawCategories
        .filter((cat): cat is string => typeof cat === 'string')
        .map((cat) => cat.trim())
        .filter((cat) => cat.length > 0),
    ),
  );

  if (categories.length === 0) {
    errors.push('Informe pelo menos uma categoria de produtos.');
  }

  let logoDataUrl: string | undefined;
  if (input.logoDataUrl !== undefined && input.logoDataUrl !== '') {
    if (typeof input.logoDataUrl !== 'string' || !input.logoDataUrl.startsWith('data:image/')) {
      errors.push('Logo inválida.');
    } else {
      logoDataUrl = input.logoDataUrl;
    }
  }

  let enabledPaymentMethods: PaymentMethod[] | undefined;
  if (input.enabledPaymentMethods !== undefined) {
    if (!Array.isArray(input.enabledPaymentMethods)) {
      errors.push('Lista de meios de pagamento inválida.');
    } else if (!input.enabledPaymentMethods.every((method) => isPaymentMethod(method))) {
      errors.push('Meio de pagamento inválido.');
    } else {
      const unique = new Set(input.enabledPaymentMethods);
      enabledPaymentMethods = PAYMENT_METHODS.filter((method) => unique.has(method));
      if (enabledPaymentMethods.length === 0) {
        errors.push('Habilite pelo menos uma forma de pagamento.');
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      organizationName,
      eventName,
      themeColor,
      categories,
      ...(adminPin ? { adminPin } : {}),
      ...(logoDataUrl ? { logoDataUrl } : {}),
      ...(enabledPaymentMethods ? { enabledPaymentMethods } : {}),
    },
  };
}

/**
 * Validates the structure and contents of an imported SharePayload before overwriting local data.
 */
export function validateSharePayload(data: unknown): ValidationResult<SharePayload> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { valid: false, errors: ['Payload de importação inválido.'] };
  }

  const record = data as Record<string, unknown>;
  const errors: string[] = [];

  if (record.version !== 1) {
    errors.push('Versão de payload não suportada.');
  }

  if (typeof record.config !== 'object' || record.config === null || Array.isArray(record.config)) {
    errors.push('Configuração ausente no payload.');
    return { valid: false, errors };
  }

  const configResult = validateAppConfigInput(
    record.config as Partial<Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>>,
  );
  if (!configResult.valid) {
    errors.push(...configResult.errors);
  }

  if (!Array.isArray(record.products)) {
    errors.push('Lista de produtos ausente ou inválida.');
    return { valid: false, errors };
  }

  const validatedProducts: Product[] = [];
  record.products.forEach((rawProduct, index) => {
    if (typeof rawProduct !== 'object' || rawProduct === null || Array.isArray(rawProduct)) {
      errors.push(`Produto #${index + 1} inválido.`);
      return;
    }
    const prodRecord = rawProduct as Partial<Product>;
    const id = typeof prodRecord.id === 'string' ? prodRecord.id.trim() : '';
    if (!id) {
      errors.push(`Produto #${index + 1} está sem identificador.`);
      return;
    }
    const productValidation = validateProductInput(prodRecord);
    if (!productValidation.valid) {
      errors.push(...productValidation.errors.map((err) => `Produto #${index + 1}: ${err}`));
      return;
    }
    validatedProducts.push({
      id,
      name: productValidation.data.name,
      priceCents: productValidation.data.priceCents,
      category: productValidation.data.category,
      emoji: productValidation.data.emoji,
      soldOut: productValidation.data.soldOut,
      order: productValidation.data.order ?? index,
    });
  });

  if (errors.length > 0 || !configResult.valid) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      version: 1,
      config: configResult.data,
      products: validatedProducts,
    },
  };
}
