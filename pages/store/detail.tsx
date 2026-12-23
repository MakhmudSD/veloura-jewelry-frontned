import React, { ChangeEvent, useEffect, useState } from 'react';
import { NextPage } from 'next';
import useDeviceDetect from '../../libs/hooks/useDeviceDetect';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import ProductBigCard from '../../libs/components/common/ProductBigCard';
import ReviewCard from '../../libs/components/store/ReviewCard';
import { Box, Button, Pagination, Stack, Typography } from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import { useMutation, useQuery, useReactiveVar } from '@apollo/client';
import { useRouter } from 'next/router';
import { Product } from '../../libs/types/product/product';
import { Member } from '../../libs/types/member/member';
import { sweetErrorHandling, sweetMixinErrorAlert, sweetTopSmallSuccessAlert } from '../../libs/sweetAlert';
import { userVar } from '../../apollo/store';
import { ProductsInquiry } from '../../libs/types/product/product.input';
import { CommentInput, CommentsInquiry } from '../../libs/types/comment/comment.input';
import { Comment } from '../../libs/types/comment/comment';
import { CommentGroup } from '../../libs/enums/comment.enum';
import { REACT_APP_API_URL, resolveProductPhoto, productPhotoAlt, productPhotoError } from '../../libs/config';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { GET_COMMENTS, GET_MEMBER, GET_PRODUCTS } from '../../apollo/user/query';
import { T } from '../../libs/types/common';
import { CREATE_COMMENT, LIKE_TARGET_PRODUCT } from '../../apollo/user/mutation';
import { Message } from '../../libs/enums/common.enum';
import { NotificationType, NotificationGroup } from '../../libs/enums/notification.enum';
import { i18n, useTranslation } from 'next-i18next';

export const getStaticProps = async ({ locale }: any) => ({
	props: {
		...(await serverSideTranslations(locale, ['common'])),
	},
});

const StoreDetail: NextPage = ({ initialInput, initialComment, ...props }: any) => {
	const device = useDeviceDetect();
	const router = useRouter();
	const { t } = useTranslation('common');
	const user = useReactiveVar(userVar);
	const [mbId, setMbId] = useState<string | null>(null);
	const [store, setStore] = useState<Member | null>(null);
	const [searchFilter, setSearchFilter] = useState<ProductsInquiry>(initialInput);
	const [storeProducts, setStoreProducts] = useState<Product[]>([]);
	const [productTotal, setProductTotal] = useState<number>(0);
	const [commentInquiry, setCommentInquiry] = useState<CommentsInquiry>(initialComment);
	const [storeComments, setStoreComments] = useState<Comment[]>([]);
	const [commentTotal, setCommentTotal] = useState<number>(0);
	const [insertCommentData, setInsertCommentData] = useState<CommentInput>({
		commentGroup: CommentGroup.MEMBER,
		commentContent: '',
		commentRefId: '',
	});

	const [likeTargetProduct] = useMutation(LIKE_TARGET_PRODUCT);
	const [createComment] = useMutation(CREATE_COMMENT);

	/** APOLLO REQUESTS **/
	const {
		loading: getStoreLoading,
		data: getStoreData,
		error: getStoreError,
		refetch: getStoreRefetch,
	} = useQuery(GET_MEMBER, {
		fetchPolicy: 'network-only',
		variables: {
			input: mbId,
		},
		skip: !mbId,
		notifyOnNetworkStatusChange: true,
		onCompleted: (data: T) => {
			setStore(data?.getMember);
			setSearchFilter((prev) => ({
				...prev,
				search: {
					...prev.search,
					memberId: data?.getMember?._id,
				},
			}));
			setCommentInquiry((prev) => ({
				...prev,
				search: {
					...prev.search,
					commentRefId: data?.getMember?._id,
				},
			}));
			setInsertCommentData((prev) => ({
				...prev,
				commentRefId: data?.getMember?._id,
			}));
		},
	});

	const {
		loading: getProductsLoading,
		data: getProductsData,
		error: getProductsError,
		refetch: getProductsRefetch,
	} = useQuery(GET_PRODUCTS, {
		fetchPolicy: 'network-only',
		variables: {
			input: searchFilter,
		},
		skip: !searchFilter.search?.memberId,
		notifyOnNetworkStatusChange: true,
		onCompleted: (data: T) => {
			setStoreProducts(data?.getProducts?.list);
			setProductTotal(data?.getProducts?.metaCounter[0]?.total || 0);
		},
	});

	const {
		loading: getCommentsLoading,
		data: getCommentsData,
		error: getCommentsError,
		refetch: getCommentsRefetch,
	} = useQuery(GET_COMMENTS, {
		fetchPolicy: 'cache-and-network',
		variables: {
			input: commentInquiry,
		},
		skip: !commentInquiry.search?.commentRefId,
		notifyOnNetworkStatusChange: true,
		onCompleted: (data: T) => {
			setStoreComments(data?.getComments?.list);
			setCommentTotal(data?.getComments?.metaCounter[0]?.total || 0);
		},
	});

	/** LIFECYCLES **/

	useEffect(() => {
		if (!router.isReady) return;
		const id = router.query.id;
		console.log('router.query.id:', id);
		if (id && typeof id === 'string') {
			setMbId(id);
		}
	}, [router.isReady, router.query.id]);

	useEffect(() => {
		if (!user || !user._id || !mbId) return;
		getStoreRefetch({ variables: { input: mbId } });
	}, [user, mbId]);

	useEffect(() => {
		if (store?._id) {
			setInsertCommentData((prev) => ({
				...prev,
				commentGroup: CommentGroup.MEMBER,
				commentRefId: store._id,
			}));
		}
	}, [store?._id]);

	useEffect(() => {
		if (searchFilter.search?.memberId) {
			getProductsRefetch({ variables: { input: searchFilter } }).then();
		}
	}, [searchFilter]);

	useEffect(() => {
		if (commentInquiry.search?.commentRefId) {
			getCommentsRefetch({ variables: { input: commentInquiry } }).then();
		}
	}, [commentInquiry]);

	/** HANDLERS **/
	const redirectToMemberPageHandler = async (memberId: string) => {
		try {
			if (memberId === user?._id) await router.push(`/mypage?memberId=${memberId}`);
			else await router.push(`/member?memberId=${memberId}`);
		} catch (error) {
			await sweetErrorHandling(error);
		}
	};

	const productPaginationChangeHandler = async (event: ChangeEvent<unknown>, value: number) => {
		setSearchFilter((prev) => ({
			...prev,
			page: value,
		}));
	};

	const commentPaginationChangeHandler = async (event: ChangeEvent<unknown>, value: number) => {
		setCommentInquiry((prev) => ({
			...prev,
			page: value,
		}));
	};

	const createCommentHandler = async () => {
		try {
			if (!user._id) throw new Error(Message.NOT_AUTHENTICATED);
			if (user._id === mbId) throw new Error('Cannot write a review to yourself');
			await createComment({ variables: { input: insertCommentData } });
			setInsertCommentData((prev) => ({ ...prev, commentContent: '' }));
			getCommentsRefetch({ variables: { input: commentInquiry } });
		} catch (err: any) {
			console.log('ERROR, createCommentHandler:', err.message);
			await sweetMixinErrorAlert(err.message).then();
		}
	};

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
			await likeTargetProduct({ variables: { input: id } }); // Server update
			await getProductsRefetch({ input: searchFilter });
		} catch (err: any) {
			console.error('ERROR on likeProductHandler', err.message);
		}
	};

	if (device === 'mobile') {
		return <Stack spacing={2} sx={{p:2}}>
          {getStoreLoading || !router.isReady ? <Typography role="status">Loading store…</Typography> : getStoreError || !store ? <Typography role="alert">Store unavailable. <Button onClick={() => void getStoreRefetch()}>Try again</Button></Typography> : <>
            <Typography component="h1" variant="h5">{store.memberNick}</Typography>
            <Typography>{store.memberDesc || 'No description provided.'}</Typography>
            <Typography>Contact details not verified. Use the in-app inquiry.</Typography><Button onClick={() => router.push("/cs?tab=contact")}>In-app contact</Button>
            <Typography component="h2" variant="h6">Products</Typography>
            {getProductsLoading ? <Typography role="status">Loading products…</Typography> : getProductsError ? <Typography role="alert">Products could not be loaded. <Button onClick={() => void getProductsRefetch()}>Try again</Button></Typography> : storeProducts.length === 0 ? <Typography>No products listed.</Typography> : storeProducts.map(product => <Stack key={product._id} direction="row" spacing={2} alignItems="center">
              <Box component="img" src={resolveProductPhoto(product.productImages?.[0])} alt={productPhotoAlt(product.productTitle, product.productImages?.[0])} onError={e => productPhotoError(e, product.productTitle)} sx={{width:100,height:100,objectFit:'cover'}}/>
              <Stack><Typography>{product.productTitle}</Typography><Typography>₩{product.productPrice.toLocaleString()}</Typography><Button onClick={() => router.push({pathname:'/product/detail',query:{id:product._id}})}>View details</Button></Stack>
            </Stack>)}
            {productTotal > 0 && <Pagination page={searchFilter.page} count={Math.max(1,Math.ceil(productTotal/searchFilter.limit))} onChange={productPaginationChangeHandler}/>}
          </>}
          <Button onClick={() => router.push('/store')}>All stores</Button>
        </Stack>;
	} else {
		return (
			<Stack className={'store-detail-page'}>
				<Stack className={'container'}>
					<Stack className={'store-info'}>
						<Box className={'left'}>
							<img
								src={
									store?.memberImage ? `${REACT_APP_API_URL}/${store?.memberImage}` : '/img/profile/defaultStore.jpg'
								}
								alt=""
							/>
							<Box
								component={'div'}
								className={'info'}
								onClick={() => redirectToMemberPageHandler(store?._id as string)}
							>
								<strong>{store?.memberFullName ?? store?.memberNick}</strong>
								<div>Contact details not verified</div><Button onClick={e => { e.stopPropagation(); router.push("/cs?tab=contact"); }}>In-app contact</Button>
								<div>
									<img src="/img/stores/description.png" alt="Description" />
									<p>
										{store?.memberDesc ??
											'No description provided.'}
									</p>
								</div>
							</Box>
						</Box>
						<Box className="right">
							<p>“Jewelry is not just an accessory — it’s a memory in gold.”</p>
						</Box>
					</Stack>
					<Stack className={'store-home-list'}>
						<Stack className={'card-wrap'}>
							{storeProducts.map((product: Product) => (
								<div className={'wrap-main'} key={product?._id}>
									<ProductBigCard
										product={product}
										user={userVar()}
										likeProductHandler={likeProductHandler}
										key={product?._id}
									/>
								</div>
							))}
						</Stack>
						<Stack className={'pagination'}>
							{productTotal ? (
								<>
									<Stack className="pagination-box">
										<Pagination
											onChange={productPaginationChangeHandler}
											variant="outlined"
											shape="rounded"
											siblingCount={1}
											boundaryCount={1}
											hidePrevButton={false}
											hideNextButton={false}
											classes={{ ul: 'custom-pagination-ul' }}
										/>
										<Typography className="total-result">
											Showing {productTotal} of {productTotal} products
										</Typography>
									</Stack>
								</>
							) : (
								<div className={'no-data'}>
									<img src="/img/icons/icoAlert.svg" alt="" />
									<p>No products found!</p>
								</div>
							)}
						</Stack>
					</Stack>
					<Stack className={'review-box'}>
						<Stack className={'main-intro'}>
							<span>Reviews</span>
							<p>we are glad to see you again</p>
						</Stack>
						{commentTotal !== 0 && (
							<Stack className={'review-wrap'}>
								<Box component={'div'} className={'title-box'}>
									<StarIcon />
									<span>
										{commentTotal} review{commentTotal > 1 ? 's' : ''}
									</span>
								</Box>
								{storeComments?.map((comment: Comment) => (
									<ReviewCard comment={comment} key={comment?._id} />
								))}
								<Stack className={'pagination'}>
									{commentTotal ? (
										<>
											<Stack className="pagination-box">
												<Pagination
													page={commentInquiry.page}
													count={Math.ceil(commentTotal / commentInquiry.limit)}
													onChange={commentPaginationChangeHandler}
													variant="outlined"
													shape="rounded"
													siblingCount={1}
													boundaryCount={1}
													hidePrevButton={false}
													hideNextButton={false}
													classes={{ ul: 'custom-pagination-ul' }}
												/>
												<Typography className="total-result">
													Showing {commentTotal} of {commentTotal} products
												</Typography>
											</Stack>
										</>
									) : (
										<div className={'no-data'}>
											<img src="/img/icons/icoAlert.svg" alt="" />
											<p>No products found!</p>
										</div>
									)}
								</Stack>
							</Stack>
						)}

						<Stack className={'leave-review-config'}>
							<Typography className={'main-title'}>Leave A Review</Typography>
							<Typography className={'review-title'}>Review</Typography>
							<textarea
								onChange={({ target: { value } }: any) => {
									setInsertCommentData((prev) => ({
										...prev,
										commentContent: value,
									}));
								}}
								value={insertCommentData.commentContent}
							></textarea>
							<Box className={'submit-btn'} component={'div'}>
								<Button
									className={'submit-review'}
									disabled={insertCommentData.commentContent === '' || user?._id === ''}
									onClick={createCommentHandler}
								>
									<Typography className={'title'}>Submit Review</Typography>
									<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 17 17" fill="none">
										<g clipPath="url(#clip0_6975_3642)">
											<path
												d="M16.1571 0.5H6.37936C6.1337 0.5 5.93491 0.698792 5.93491 0.944458C5.93491 1.19012 6.1337 1.38892 6.37936 1.38892H15.0842L0.731781 15.7413C0.558156 15.915 0.558156 16.1962 0.731781 16.3698C0.818573 16.4566 0.932323 16.5 1.04603 16.5C1.15974 16.5 1.27345 16.4566 1.36028 16.3698L15.7127 2.01737V10.7222C15.7127 10.9679 15.9115 11.1667 16.1572 11.1667C16.4028 11.1667 16.6016 10.9679 16.6016 10.7222V0.944458C16.6016 0.698792 16.4028 0.5 16.1571 0.5Z"
												fill="#181A20"
											/>
										</g>
										<defs>
											<clipPath id="clip0_6975_3642">
												<rect width="16" height="16" fill="white" transform="translate(0.601562 0.5)" />
											</clipPath>
										</defs>
									</svg>
								</Button>
							</Box>
						</Stack>
					</Stack>
				</Stack>
			</Stack>
		);
	}
};

StoreDetail.defaultProps = {
	initialInput: {
		page: 1,
		limit: 9,
		search: {
			memberId: '',
		},
	},
	initialComment: {
		page: 1,
		limit: 5,
		sort: 'createdAt',
		direction: 'ASC',
		search: {
			commentRefId: '',
		},
	},
};

export default withLayoutBasic(StoreDetail);
