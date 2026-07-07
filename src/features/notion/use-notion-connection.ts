import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  invokeNotionOAuthDisconnect,
  invokeNotionOAuthExchange,
  invokeNotionOAuthStatus,
  invokeNotionTokenSet,
  type NotionOAuthStatus,
} from '@/lib/supabase';

import { NotionOAuthCancelledError, runNotionOAuthFlow } from './notion-oauth-client';

const STATUS_QUERY_KEY = ['notion-oauth-status'] as const;

/**
 * Connection state for the user's Notion workspace. The server
 * (`notion-oauth-status`) is the source of truth: it knows whether the
 * user is on a per-user OAuth grant, a per-user Internal Integration
 * token, or the legacy env-based single-user credentials.
 */
export function useNotionConnection() {
  const queryClient = useQueryClient();

  const status = useQuery<NotionOAuthStatus>({
    queryKey: STATUS_QUERY_KEY,
    queryFn: invokeNotionOAuthStatus,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const invalidateStatus = () => {
    queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
  };

  const connect = useMutation({
    mutationFn: async () => {
      const { code, redirectUri } = await runNotionOAuthFlow();
      return invokeNotionOAuthExchange({ code, redirectUri });
    },
    onSuccess: invalidateStatus,
  });

  /** OAuth alternative: store a per-user Internal Integration token. */
  const connectWithToken = useMutation({
    mutationFn: (token: string) => invokeNotionTokenSet({ token }),
    onSuccess: invalidateStatus,
  });

  const disconnect = useMutation({
    mutationFn: () => invokeNotionOAuthDisconnect(),
    onSuccess: invalidateStatus,
  });

  return { status, connect, connectWithToken, disconnect };
}

export { NotionOAuthCancelledError };
