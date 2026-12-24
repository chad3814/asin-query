export interface CreatedApiKey {
  token: string;
  name: string;
  prefix: string;
}

export interface CreateApiKeyActionState {
  error: string | null;
  created: CreatedApiKey | null;
}

export const INITIAL_CREATE_API_KEY_STATE: CreateApiKeyActionState = {
  error: null,
  created: null,
};

export interface ApiKeyActionState {
  error: string | null;
}
