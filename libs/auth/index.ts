import decodeJWT from 'jwt-decode';
import { initializeApollo } from '../../apollo/client';
import { userVar } from '../../apollo/store';
import { CustomJwtPayload } from '../types/customJwtPayload';
import { rememberPrivateTab } from '../visitor/public';
import { LOGIN, SIGN_UP } from '../../apollo/user/mutation';

// Client-side expiry/shape validation is only a UX guard. The server authenticates
// every privileged operation and validates the JWT signature.
function decodeActiveClaims(token: string): CustomJwtPayload | null {
  try {
    const claims = decodeJWT<CustomJwtPayload & { exp?: number }>(token);
    return typeof claims._id === 'string' && !!claims._id &&
      typeof claims.exp === 'number' && claims.exp * 1000 > Date.now() ? claims : null;
  } catch { return null; }
}

export function getJwtToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const token = localStorage.getItem('accessToken') ?? '';
    return decodeActiveClaims(token) ? token : '';
  } catch { return ''; }
}

export function setJwtToken(token: string) {
  if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED === 'true') { try { rememberPrivateTab(sessionStorage); } catch {} }
  localStorage.setItem('accessToken', token);
}

async function saveSession(token: unknown) {
  if (typeof token !== 'string' || !decodeActiveClaims(token)) throw new Error('Authentication could not be confirmed. Please try again.');
  // Prevent a previous user's cached private results from carrying into a new session.
  await initializeApollo().clearStore();
  updateStorage({ jwtToken: token });
  updateUserInfo(token);
}

export const logIn = async (nick: string, password: string): Promise<void> => {
  try {
    const { data } = await initializeApollo().mutate({
      mutation: LOGIN,
      variables: { input: { memberNick: nick, memberPassword: password } },
      fetchPolicy: 'no-cache',
      context: { silentErrors: true },
    });
    await saveSession(data?.login?.accessToken);
  } catch {
    throw new Error('Sign-in failed. Check your details and try again.');
  }
};

export const signUp = async (nick: string, password: string, phone: string, type: string): Promise<void> => {
  if (type !== 'USER' && type !== 'STORE') throw new Error('Invalid account type.');
  try {
    const { data } = await initializeApollo().mutate({
      mutation: SIGN_UP,
      variables: { input: { memberNick: nick, memberPassword: password, memberPhone: phone, memberType: type } },
      fetchPolicy: 'no-cache',
      context: { silentErrors: true },
    });
    await saveSession(data?.signup?.accessToken);
  } catch {
    throw new Error('Sign-up could not be confirmed. Try signing in before repeating sign-up.');
  }
};

export const updateStorage = ({ jwtToken }: { jwtToken: any }) => {
	setJwtToken(jwtToken);
	window.localStorage.setItem('login', Date.now().toString());
};

export const updateUserInfo = (jwtToken: any) => {
	if (!jwtToken) return false;

	const claims = typeof jwtToken === 'string' ? decodeActiveClaims(jwtToken) : null;
	if (!claims) { deleteStorage(); deleteUserInfo(); return false; }
	userVar({
		_id: claims._id ?? '',
		memberType: claims.memberType ?? '',
		memberStatus: claims.memberStatus ?? '',
		memberAuthType: claims.memberAuthType,
		memberPhone: claims.memberPhone ?? '',
		memberNick: claims.memberNick ?? '',
		memberFullName: claims.memberFullName ?? '',
		memberImage:
			claims.memberImage === null || claims.memberImage === undefined
				? '/img/profile/defaultUser.svg'
				: `${claims.memberImage}`,
		memberAddress: claims.memberAddress ?? '',
		memberDesc: claims.memberDesc ?? '',
		memberProducts: claims.memberProducts,
		memberRank: claims.memberRank,
		memberArticles: claims.memberArticles,
		memberPoints: claims.memberPoints,
		memberLikes: claims.memberLikes,
		memberViews: claims.memberViews,
		memberWarnings: claims.memberWarnings,
		memberBlocks: claims.memberBlocks,
	});
};

export const logOut = () => {
	deleteStorage();
	deleteUserInfo();
	window.location.reload()
};

const deleteStorage = () => {
	if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED === 'true') { try { rememberPrivateTab(sessionStorage); } catch {} }
	localStorage.removeItem('accessToken');
	sessionStorage.removeItem('veloura:lastDemoOrder');
	window.localStorage.setItem('logout', Date.now().toString());
};

const deleteUserInfo = () => {
	userVar({
		_id: '',
		memberType: '',
		memberStatus: '',
		memberAuthType: '',
		memberPhone: '',
		memberNick: '',
		memberFullName: '',
		memberImage: '',
		memberAddress: '',
		memberDesc: '',
		memberProducts: 0,
		memberRank: 0,
		memberArticles: 0,
		memberPoints: 0,
		memberLikes: 0,
		memberViews: 0,
		memberWarnings: 0,
		memberBlocks: 0,
	});
};