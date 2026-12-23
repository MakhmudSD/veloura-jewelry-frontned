import { listingOptions } from '../../libs/catalog/listingPresentation';
import React, { ChangeEvent, MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { NextPage } from 'next';
import {
	Box,
	Button,
	Menu,
	MenuItem,
	Pagination,
	Stack,
	Typography,
	OutlinedInput,
	IconButton,
	Tooltip,
	Skeleton,
} from '@mui/material';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import RefreshIcon from '@mui/icons-material/Refresh';
import useDeviceDetect from '../../libs/hooks/useDeviceDetect';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import CatalogStatus from '../../libs/components/common/CatalogStatus';
import { readCatalogInput } from '../../libs/catalog/queryState';
import { resolveProductPhoto, productPhotoAlt, productPhotoError } from '../../libs/config';
import Filter from '../../libs/components/product/Filter';
import { useRouter } from 'next/router';
import { ProductsInquiry } from '../../libs/types/product/product.input';
import { Product } from '../../libs/types/product/product';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import { Direction, Message } from '../../libs/enums/common.enum';
import { GET_PRODUCTS } from '../../apollo/user/query';
import { useMutation, useQuery } from '@apollo/client';
import ProductCard from '../../libs/components/product/ProductCard';
import { LIKE_TARGET_PRODUCT } from '../../apollo/user/mutation';
import { T } from '../../libs/types/common';
import { userVar } from '../../apollo/store';
import { sweetMixinErrorAlert } from '../../libs/sweetAlert';
import { i18n, useTranslation } from 'next-i18next';

export const getStaticProps = async ({ locale }: any) => ({
	props: {
		...(await serverSideTranslations(locale, ['common'])),
	},
});

const ProductList: NextPage = ({ initialInput, ...props }: any) => {
	const device = useDeviceDetect();
	const router = useRouter();
	const { t } = useTranslation('common');
	const searchFilter = useMemo(() => readCatalogInput(router.query.input, initialInput), [router.query.input, initialInput]);
	const searchFilterRef = useRef(searchFilter);
	searchFilterRef.current = searchFilter;
	const setSearchFilter: React.Dispatch<React.SetStateAction<ProductsInquiry>> = (value) => {
		const next = typeof value === 'function' ? value(searchFilterRef.current) : value;
		if (JSON.stringify(next) === JSON.stringify(searchFilterRef.current)) return;
		searchFilterRef.current = next;
		void router.replace({ pathname: '/product', query: { input: JSON.stringify(next) } }, undefined, { shallow: true, scroll: false }).catch(() => undefined);
	};
	const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
	const [sortingOpen, setSortingOpen] = useState(false);
	const [filterSortName, setFilterSortName] = useState('Recommendations');
	const [searchText, setSearchText] = useState<string>(searchFilter.search.text ?? '');
	const searchTimer = useRef<ReturnType<typeof setTimeout>>();
	useEffect(() => { setSearchText(searchFilter.search.text ?? ''); return () => { if (searchTimer.current) clearTimeout(searchTimer.current); }; }, [searchFilter.search.text]);
	const changeSearch = (text: string) => {
		setSearchText(text);
		if (searchTimer.current) clearTimeout(searchTimer.current);
		searchTimer.current = setTimeout(() => setSearchFilter(previous => ({ ...previous, page: 1, search: { ...previous.search, text: text.slice(0, 100) } })), 400);
	};

	/** APOLLO REQUESTS **/
	const [likeTargetProduct] = useMutation(LIKE_TARGET_PRODUCT);

	const {
		loading: getProductsLoading,
		data: getProductsData,
		error: getProductsError,
		refetch: getProductsRefetch,
	} = useQuery(GET_PRODUCTS, {
		fetchPolicy: 'cache-and-network',
		variables: { input: searchFilter },
		skip: !router.isReady,
		context: { silentErrors: true },
		notifyOnNetworkStatusChange: true,
	});
	const products: Product[] = getProductsData?.getProducts?.list ?? [];
	const total = getProductsData?.getProducts?.metaCounter?.[0]?.total ?? 0;
	const currentPage = searchFilter.page;
	const retry = () => { void getProductsRefetch().catch(() => undefined); };

	const likeProductHandler = async (user: T, id: string) => {
		try {
			const user = userVar();
			if (!user || !user._id) {
				let message = '';
				if (i18n?.language === 'kr') {
					message = '좋아요를 누르려면 로그인해야 합니다.';
				} else if (i18n?.language === 'uz') {
					message = 'Tizimga login boling';
				} else {
					message = 'You must be logged in to like';
				}

				await sweetMixinErrorAlert(message, 2000, () => {
					router.push('/account/join'); // navigate AFTER alert closes
				});

				return;
			}

			if (!id) return;
			const product = products?.find((p: Product) => p._id === id);
			await likeTargetProduct({ variables: { input: id } });
			await getProductsRefetch({ input: searchFilter });
		} catch (_err: any) {}
	};

	const refreshHandler = () => {
		if (searchTimer.current) clearTimeout(searchTimer.current);
		setSearchText('');
		setSearchFilter(initialInput);
	};

	const handlePaginationChange = async (event: ChangeEvent<unknown>, value: number) => {
		const updatedFilter = { ...searchFilter, page: value };
		setSearchFilter(updatedFilter);
	};

	const sortingClickHandler = (e: MouseEvent<HTMLElement>) => {
		setAnchorEl(e.currentTarget);
		setSortingOpen(true);
	};

	const sortingCloseHandler = () => {
		setSortingOpen(false);
		setAnchorEl(null);
	};

	const sortingHandler = (e: React.MouseEvent<HTMLLIElement>) => {
		let updatedFilter = { ...searchFilter };
		switch (e.currentTarget.id) {
			case 'recommendations':
				updatedFilter.sort = 'createdAt';
				updatedFilter.direction = Direction.DESC;
				setFilterSortName('Recommendations');
				break;
			case 'lowest':
				updatedFilter.sort = 'productPrice';
				updatedFilter.direction = Direction.ASC;
				setFilterSortName('Lowest Price');
				break;
			case 'highest':
				updatedFilter.sort = 'productPrice';
				updatedFilter.direction = Direction.DESC;
				setFilterSortName('Highest Price');
				break;
		}
		setSearchFilter(updatedFilter);
		setSortingOpen(false);
		setAnchorEl(null);
	};

	if (device === 'mobile') return (
		<Stack spacing={2} sx={{ p: 2 }}>
			<Typography variant="h5">Products</Typography>
			<OutlinedInput value={searchText} inputProps={{ maxLength: 100, 'aria-label': 'Search products' }} onChange={e => changeSearch(e.target.value)} placeholder="Search products" />
			<Button onClick={refreshHandler}>Clear filters</Button>
			<CatalogStatus loading={getProductsLoading || !router.isReady} failed={!!getProductsError} count={products.length} retry={retry} />
			{!getProductsError && products.map(product => (
				<Stack key={product._id} direction="row" alignItems="center" spacing={2} sx={{ borderBottom: '1px solid #ddd', pb: 2 }}>
					<Box component="img" src={resolveProductPhoto(product.productImages?.[0])} alt={productPhotoAlt(product.productTitle, product.productImages?.[0])} onError={e => productPhotoError(e, product.productTitle)} sx={{ width: 100, height: 100, objectFit: 'cover' }} />
					<Box flex={1}><Typography>{product.productTitle}</Typography><Typography>₩{product.productPrice.toLocaleString()}</Typography>{listingOptions(product).map(option => <Typography key={option} variant="caption" display="block">{option}</Typography>)}
					<Button onClick={() => router.push({ pathname: '/product/detail', query: { id: product._id } })}>View details</Button></Box>
				</Stack>
			))}
			{!getProductsError && products.length > 0 && <Pagination page={currentPage} count={Math.max(1, Math.ceil(total / searchFilter.limit))} onChange={handlePaginationChange} />}
		</Stack>
	);

	return (
		<div id="product-list-page">
			<div className="container">
				{/* Search Input Row */}
				<Stack className={'find-your-product'} mb={'30px'}>
					<Stack className={'input-box'}>
						<OutlinedInput
							value={searchText}
							type={'text'}
							className={'search-input'}
							placeholder={'What product are you looking for?'}
							inputProps={{ maxLength: 100, 'aria-label': 'Search products' }}
							onChange={(e: any) => changeSearch(e.target.value)}
							endAdornment={
								<>
									<img src={'/img/icons/search_icon.png'} alt={''} />
									<CancelRoundedIcon onClick={() => changeSearch('')} style={{ cursor: 'pointer' }} />
								</>
							}
						/>
						<Tooltip title="Clear All">
							<IconButton onClick={refreshHandler}>
								<RefreshIcon />
							</IconButton>
						</Tooltip>
					</Stack>
				</Stack>

				{/* Filter + Sort Row */}
				<Box className="filter-top-bar">
					<span className="filter-label">
						<i className="fa-solid fa-sliders" /> Filter By:
					</span>
					<Filter searchFilter={searchFilter} setSearchFilter={setSearchFilter} initialInput={initialInput} />
					<Box className="sort-box">
						<span>
							<i className="fa-solid fa-sort-amount-down" /> Sort By:
						</span>{' '}
						<Button onClick={sortingClickHandler} endIcon={<KeyboardArrowDownRoundedIcon />}>
							{filterSortName}
						</Button>
						<Menu anchorEl={anchorEl} open={sortingOpen} onClose={sortingCloseHandler}>
							<MenuItem onClick={sortingHandler} id={'recommendations'} disableRipple>
								Recommendations
							</MenuItem>
							<MenuItem onClick={sortingHandler} id={'lowest'} disableRipple>
								Lowest Price
							</MenuItem>
							<MenuItem onClick={sortingHandler} id={'highest'} disableRipple>
								Highest Price
							</MenuItem>
						</Menu>
					</Box>
				</Box>

				{/* Product List */}
				<Stack className="product-page">
					<Stack className="main-config">
						<Stack className="list-config">
							<CatalogStatus loading={getProductsLoading || !router.isReady} failed={!!getProductsError} count={products.length} retry={retry} />
							{!getProductsError && products.map((product: Product) => (
								<ProductCard key={product._id} product={product} user={userVar()} likeProductHandler={likeProductHandler} />
							))}

						</Stack>

						{/* Pagination */}
						{!getProductsError && products.length > 0 && (
							<Stack className="pagination-config">
								<Pagination
									page={currentPage}
									count={Math.ceil(total / searchFilter.limit)}
									onChange={handlePaginationChange}
									variant="outlined"
									shape="rounded"
									siblingCount={1}
									boundaryCount={1}
									hidePrevButton={false}
									hideNextButton={false}
									classes={{ ul: 'custom-pagination-ul' }}
								/>
								<Typography className="total-result">
									Showing {products.length} of {total} products
								</Typography>
							</Stack>
						)}
					</Stack>
				</Stack>
			</div>
		</div>
	);
};

ProductList.defaultProps = {
	initialInput: {
		page: 1,
		limit: 9,
		sort: 'createdAt',
		direction: 'DESC',
		search: {},
	},
};

export default withLayoutBasic(ProductList);
