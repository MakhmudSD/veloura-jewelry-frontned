import { useMemo } from 'react';
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  NormalizedCacheObject,
  from,
} from '@apollo/client';
import createUploadLink from 'apollo-upload-client/public/createUploadLink.js';
import { onError } from '@apollo/client/link/error';

import { getJwtToken } from '../libs/auth';
import { sweetErrorAlert } from '../libs/sweetAlert';
import { REACT_APP_API_GRAPHQL_URL } from '../libs/config';

let apolloClient: ApolloClient<NormalizedCacheObject> | undefined;

/* ============================ Auth helpers ============================ */
function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {};
  const token = getJwtToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

/* ============================== Apollo links ============================== */
const authLink = new ApolloLink((operation, forward) => {
  operation.setContext(({ headers = {} }) => ({
    headers: { ...headers, ...getHeaders() },
  }));
  return forward(operation!);
});

const httpLink = createUploadLink({
  uri: REACT_APP_API_GRAPHQL_URL,
  headers: { 'apollo-require-preflight': 'true' },
}) as unknown as ApolloLink;

const errorLink = onError(({ graphQLErrors, networkError, operation }) => {
  if (operation.getContext().silentErrors) return;
  if (graphQLErrors?.length) {
    const code = graphQLErrors[0]?.extensions?.code;
    sweetErrorAlert(code === 'UNAUTHENTICATED'
      ? 'Please sign in again.'
      : code === 'FORBIDDEN' ? 'You do not have permission for this action.' : 'Unable to complete the request. Please try again.');
  } else if (networkError) {
    sweetErrorAlert('Connection unavailable. Please try again.');
  }
});

/* ============================ Apollo client init ========================== */
function createApolloClient() {
  return new ApolloClient({
    ssrMode: typeof window === 'undefined',
    link: from([errorLink, authLink, httpLink]),
    cache: new InMemoryCache(),
    resolvers: {},
  });
}

export function initializeApollo(initialState: any = null) {
  const _apolloClient = apolloClient ?? createApolloClient();
  if (initialState) _apolloClient.cache.restore(initialState);
  if (typeof window === 'undefined') return _apolloClient;
  if (!apolloClient) apolloClient = _apolloClient;
  return _apolloClient;
}

export function useApollo(initialState: any) {
  return useMemo(() => initializeApollo(initialState), [initialState]);
}
