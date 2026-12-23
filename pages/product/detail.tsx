import { listingOptions, isRingListing, requestedRingSize } from '../../libs/catalog/listingPresentation';
import Head from 'next/head';
import React, { ChangeEvent, useEffect, useState } from 'react';
import { Box, Button, CircularProgress, Divider, IconButton, Stack, Typography } from '@mui/material';
import useDeviceDetect from '../../libs/hooks/useDeviceDetect';
import withLayoutFull from '../../libs/components/layout/LayoutFull';
import { NextPage } from 'next';
import Review from '../../libs/components/product/Review';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Navigation, Pagination } from 'swiper';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import { useMutation, useQuery, useReactiveVar } from '@apollo/client';
import { useRouter } from 'next/router';
import { Product } from '../../libs/types/product/product';
import moment from 'moment';
import { formatterStr, likeTargetProductHandler } from '../../libs/utils';
import { resolveProductPhoto, productPhotoAlt, productPhotoError, ringSize } from '../../libs/config';
import { basketItemsVar, setBasketItems, userVar } from '../../apollo/store';
import { CommentInput, CommentsInquiry } from '../../libs/types/comment/comment.input';
import { Comment } from '../../libs/types/comment/comment';
import { CommentGroup } from '../../libs/enums/comment.enum';
import { Pagination as MuiPagination } from '@mui/material';
import Link from 'next/link';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import 'swiper/css';
import 'swiper/css/pagination';
import ProductBigCard from '../../libs/components/common/ProductBigCard';
import { GET_COMMENTS, GET_PRODUCT, GET_PRODUCTS } from '../../apollo/user/query';
import { Direction, Message } from '../../libs/enums/common.enum';
import { T } from '../../libs/types/common';
import {
	CREATE_COMMENT,
	LIKE_TARGET_PRODUCT,
	REMOVE_COMMENT,
	UPDATE_COMMENT,
} from '../../apollo/user/mutation';
import { sweetErrorHandling, sweetMixinErrorAlert } from '../../libs/sweetAlert';
import { ProductsInquiry } from '../../libs/types/product/product.input';
import { i18n, useTranslation } from 'next-i18next';
import { availableStock, canAddToCart } from '../../libs/checkout/fulfillment';

export const getStaticProps = async ({ locale }: any) => ({
	props: {
		...(await serverSideTranslations(locale, ['common'])),
	},
});

const ProductDetail: NextPage = ({ initialComment, initialInput, ...props }: any) => {
	const device = useDeviceDetect();
	const router = useRouter();
	const { t } = useTranslation('common');
	const user = useReactiveVar(userVar);
	const [productId, setproductId] = useState<string | null>(null);
	const [product, setProduct] = useState<Product | null>(null);
	const [slideImage, setSlideImage] = useState<string>('');
	const [destinationProducts, setDestinationProducts] = useState<Product[]>([]);
	const [commentInquiry, setCommentInquiry] = useState<CommentsInquiry>(initialComment);
	const [productComments, setProductComments] = useState<Comment[]>([]);
	const [commentTotal, setCommentTotal] = useState<number>(0);
	const [liked, setLiked] = useState(product?.meLiked?.[0]?.myFavorite || false);
	const [glow, setGlow] = useState(false);
	const [selectedRingSize, setSelectedRingSize] = useState<string>("");
	const [quantity, setQuantity] = useState(1);

	const [insertCommentData, setInsertCommentData] = useState<CommentInput>({
		commentGroup: CommentGroup.PRODUCT,
		commentContent: '',
		commentRefId: '',
	});

	/** APOLLO REQUESTS **/
	const [likeTargetProduct] = useMutation(LIKE_TARGET_PRODUCT);
	const [createComment] = useMutation(CREATE_COMMENT);
	const [updateComment] = useMutation(UPDATE_COMMENT);
	const [removeComment] = useMutation(REMOVE_COMMENT);

	const [searchFilter, setSearchFilter] = useState<ProductsInquiry>(
		initialInput,
	);

	const {
		loading: getProductLoading,
		data: getProductData,
		error: getProductError,
		refetch: getProductRefetch,
	} = useQuery(GET_PRODUCT, {
		fetchPolicy: 'network-only',
		variables: { input: productId },
		skip: !productId,
		notifyOnNetworkStatusChange: true,
		context: { silentErrors: true },
	});

	useEffect(() => {
		if (!getProductData?.getProduct) return;
		setProduct(getProductData.getProduct);
		setSlideImage(getProductData.getProduct.productImages?.[0] ?? '');

	}, [getProductData]);
	useEffect(() => setSelectedRingSize(""), [productId]);

	const {
		loading: getProductsLoading,
		data: getProductsData,
		error: getProductsError,
		refetch: getProductsRefetch,
	} = useQuery(GET_PRODUCTS, {
		fetchPolicy: 'cache-and-network',
		variables: {
			input: {
				page: 1,
				limit: 4,
				sort: 'createdAt',
				direction: Direction.DESC,
				search: {
					locationList: product?.productLocation ? [product?.productLocation] : [],
				},
			},
		},
		skip: !productId && !product,
		notifyOnNetworkStatusChange: true,
		onCompleted: (data: T) => {
			if (data?.getProducts?.list) setDestinationProducts(data?.getProducts?.list);
		},
	});

	const {
		loading: getCommentsLoading,
		data: getCommentsData,
		error: getCommentsError,
		refetch: getCommentsRefetch,
	} = useQuery(GET_COMMENTS, {
		fetchPolicy: 'cache-and-network',
		variables: { input: initialComment },
		skip: !commentInquiry.search.commentRefId,
		notifyOnNetworkStatusChange: true,
		onCompleted: (data: T) => {
			if (data?.getComments?.list) setProductComments(data?.getComments?.list);
			setCommentTotal(data?.getComments?.metaCounter[0]?.total ?? 0);
		},
	});

	/** LIFECYCLES **/
	useEffect(() => {
		if (router.query.id) {
			setproductId(router.query.id as string);
			setCommentInquiry({
				...commentInquiry,
				search: {
					commentRefId: router.query.id as string,
				},
			});
			setInsertCommentData({
				...insertCommentData,
				commentRefId: router.query.id as string,
			});
		}
	}, [router]);

	useEffect(() => {
		if (commentInquiry.search.commentRefId) {
			getCommentsRefetch({
				input: commentInquiry,
			});
		}
	}, [commentInquiry]);

	useEffect(() => {
		if (product?.productImages?.length && !slideImage) {
			if (product?.productImages?.length) {
				setSlideImage(product.productImages[0]);
			}
		}
	}, [product, slideImage]);


	/** HANDLERS **/
	const changeImageHandler = (image: string) => {
		setSlideImage(image);
	};

	const commentPaginationChangeHandler = async (event: ChangeEvent<unknown>, value: number) => {
		commentInquiry.page = value;
		setCommentInquiry({ ...commentInquiry });
	};

	const handleLikeClick = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		if (productId) {
			if (productId) {
				likeProductHandler(user, productId);
			}
		}
		setLiked((prev) => !prev);
		setGlow(true);
		setTimeout(() => setGlow(false), 600);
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

	const isRingCategory = isRingListing(product?.productCategory);

	const createCommentHandler = async () => {
		try {
			if (!user._id) throw new Error(Message.NOT_AUTHENTICATED);
			await createComment({ variables: { input: insertCommentData } });
			setInsertCommentData({ ...insertCommentData, commentContent: '' });
			await getCommentsRefetch({ input: commentInquiry });
		} catch (err: any) {
			await sweetErrorHandling(err);
		}
	};

	const toFullImageUrl = (img: string) => resolveProductPhoto(img);

	const handleAdd = (
		id: string,
		title: string,
		image: string,
		price: number,
		chosenRingSize?: number | null,
		chosenWeight?: number | null,
		chosenQty: number = 1,
	) => {
		const currentItems = basketItemsVar();
		const index = currentItems.findIndex((item) => item.productId === id);
		const updatedItems = currentItems.map(row => ({...row}));
		if (!product || !canAddToCart(product, index >= 0 ? currentItems[index].itemQuantity : 0, chosenQty) || (index < 0 && currentItems.length >= 50)) {
			void sweetMixinErrorAlert('Not enough available stock or cart limit reached.');
			return;
		}

		if (index > -1) {
			updatedItems[index].itemQuantity = Math.max(1, (updatedItems[index].itemQuantity || 0) + (chosenQty || 1));
			if (typeof chosenRingSize !== 'undefined')
				updatedItems[index].ringSize = chosenRingSize !== null ? String(chosenRingSize) : null;
			if (typeof chosenWeight !== 'undefined')
				updatedItems[index].weight = chosenWeight !== null ? String(chosenWeight) : null;

			if (updatedItems[index].productImages && !String(updatedItems[index].productImages).startsWith('http')) {
				updatedItems[index].productImages = toFullImageUrl(updatedItems[index].productImages);
			}
		} else {
			updatedItems.push({
				id,
				_id: id,
				productId: id,
				productTitle: title,
				productImages: toFullImageUrl(image),
				productPrice: price,
				itemQuantity: chosenQty || 1,
				ringSize:
					typeof chosenRingSize !== 'undefined' ? (chosenRingSize !== null ? String(chosenRingSize) : null) : null,
				weight: typeof chosenWeight !== 'undefined' ? (chosenWeight !== null ? String(chosenWeight) : null) : null,
				memberNick: product?.memberData?.memberNick || '',
				memberId: product?.memberData?._id || null,
			});
		}

		setBasketItems(updatedItems);
	};

	/** HANDLERS **/
	const pushDetailHandler = async (storeId: string) => {
		router.push({ pathname: '/store/detail', query: { id: storeId } });
	};

	const handleAddClick = (e: React.MouseEvent) => {
		e.stopPropagation();
		if (!user?._id) { void router.push('/account/join?referrer=' + encodeURIComponent(router.asPath)); return; }

		if (product) {
            if (isRingCategory && requestedRingSize(selectedRingSize) === null) {
                void sweetMixinErrorAlert('Choose your requested ring size before adding to the cart.');
                return;
            }
			handleAdd(
				product._id,
				product.productTitle,
				slideImage,
				product.productPrice,
				isRingCategory ? requestedRingSize(selectedRingSize) : null,
				null,
				quantity,
			);
		}
	};

	if (getProductLoading) {
		return (
			<Stack sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', height: '1000px' }}>
				<CircularProgress size={'4rem'} />
			</Stack>
		);
	}

	if (getProductError || !product) {
		return <Stack role="status" spacing={2} sx={{ p: 4, textAlign: 'center' }}>
			<Typography>{getProductError ? 'Product details could not be loaded.' : 'Product unavailable.'}</Typography>
			{getProductError && <Button onClick={() => void getProductRefetch().catch(() => undefined)}>Try again</Button>}
			<Button onClick={() => router.push('/product')}>Back to products</Button>
		</Stack>;
	}
	if (device === 'mobile') {
		return <Stack spacing={2} sx={{ p: 2 }}><Head><title>{product.productTitle} | Veloura</title></Head>
			<Box component="img" src={resolveProductPhoto(slideImage || product.productImages?.[0])} alt={productPhotoAlt(product.productTitle, slideImage || product.productImages?.[0])} onError={e => productPhotoError(e, product.productTitle)} sx={{ width: '100%', maxHeight: 400, objectFit: 'contain' }}/>
			<Typography variant="h5">{product.productTitle}</Typography>
			<Typography>₩{product.productPrice.toLocaleString()}</Typography>
			<Typography>{product.productDesc || 'No description provided.'}</Typography>
			<Typography>Available stock: {availableStock(product)} units (excluding reserved units)</Typography>
			{listingOptions(product).map(option => <Typography key={option} variant="caption">{option}</Typography>)}
			{isRingCategory && <Stack spacing={1}>
              <Typography>Requested ring size</Typography>
              <Typography variant="caption">Size is not sent with the order request yet. Mention your requested size and confirm availability via in-app inquiry.</Typography>
              <select aria-label="Requested ring size" value={selectedRingSize} onChange={e=>setSelectedRingSize(e.target.value)}>
                <option value="">Choose a size</option>{ringSize.filter(size=>size>0).map(size=><option key={size} value={size}>{size}</option>)}
              </select>
            </Stack>}
            <Button variant="contained" disabled={availableStock(product)===0} onClick={handleAddClick}>Add to cart</Button>
            {product.memberId && <Button onClick={() => router.push({pathname:'/store/detail',query:{id:product.memberId}})}>Seller: {product.memberData?.memberNick || 'View store'}</Button>}
            <Typography component="h2" variant="h6">Comments</Typography>
            {getCommentsLoading ? <Typography role="status">Loading comments…</Typography> : getCommentsError ? <Typography role="alert">Comments unavailable. <Button onClick={() => void getCommentsRefetch({input:commentInquiry})}>Try again</Button></Typography> : productComments.length === 0 ? <Typography>No comments yet.</Typography> : productComments.map(comment => <Stack key={comment._id} sx={{overflowWrap:'anywhere'}}><Typography variant="subtitle2">{comment.memberData?.memberNick || 'Member'}</Typography><Typography>{comment.commentContent}</Typography></Stack>)}
            {commentTotal > commentInquiry.limit && <MuiPagination page={commentInquiry.page} count={Math.ceil(commentTotal/commentInquiry.limit)} onChange={commentPaginationChangeHandler}/>}
            {destinationProducts.some(related => related._id !== product._id) && <Stack spacing={1}><Typography component="h2" variant="h6">Related products</Typography>{destinationProducts.filter(related=>related._id!==product._id).map(related=><Button key={related._id} onClick={()=>router.push({pathname:'/product/detail',query:{id:related._id}})}>{related.productTitle}</Button>)}</Stack>}
			<Button onClick={() => router.push('/checkout')}>View demo checkout</Button>
			<Button onClick={() => router.push('/product')}>Back to products</Button>
		</Stack>;

	} else {
		return (
			<div id={'product-detail-page'}><Head><title>{product.productTitle} | Veloura</title></Head>
				<div className={'container'}>
					<Stack className="detail-top">
						<Stack className={'detail-img'}>
							<Stack className={'sub-images vertical'}>
								{product?.productImages.filter((img, i, all) => all.findIndex(other => resolveProductPhoto(other) === resolveProductPhoto(img)) === i).map((subImg: string, idx: number) => {
									const imagePath: string = resolveProductPhoto(subImg);
									return (
										<Stack
											className={`sub-img-box ${slideImage === subImg ? 'active' : ''}`}
											onClick={() => changeImageHandler(subImg)}
											key={subImg}
										>
											<img src={imagePath} alt={productPhotoAlt(product.productTitle + " image " + (idx+1), subImg)} onError={e => productPhotoError(e, product.productTitle)} />
										</Stack>
									);
								})}
							</Stack>

							{/* Main image on the right */}
							<Stack className={'main-image'}>
								<img
									src={resolveProductPhoto(slideImage)}
									alt={productPhotoAlt(product.productTitle, slideImage)}
								onError={e => productPhotoError(e, product.productTitle)}
								/>
							</Stack>
						</Stack>

						<Stack className={'detail-content'}>
							<Box className="detail-title">
								<span>{product?.productTitle}</span>
							</Box>
							<Box className="detail-review">
								{/* Stars */}

								{/* Review Count */}
								<h4>{product?.productComments || 0} comments</h4>
							</Box>

							<Box className="detail-price">
								<span>KRW{formatterStr(product?.productPrice)}</span>
							</Box>
							<Box className="detail-location">
								<span>Listing location: {product?.productLocation || "Not specified"} (not verified)</span>
							</Box>
							<Box className="detail-description">
								<span>{product?.productDesc}</span>
							</Box>

							{isRingCategory && (
								<Box className="size-section">
									<label className="label">Requested size:</label>
									<select
										className="dropdown"
										value={selectedRingSize}
										onChange={(e) => setSelectedRingSize(e.target.value)}
 aria-label="Requested ring size"
									>
										<option value="">Choose a size</option>
{ringSize.filter(size => size > 0).map((size) => (
											<option key={size} value={size}>
												{size}
											</option>
										))}
									</select>
									<Typography variant="caption">Size is not sent with the order request yet. Mention your requested size and confirm availability via in-app inquiry.</Typography>
								</Box>
							)}

							<Box className="detail-weight">
								<span>Weight not verified</span>
							</Box>

							<Box className="detail-other-info">
								<div className="info-item">
									<img src="/img/icons/material-detail.png" alt="" />
									{product?.productMaterial || 'N/A'}
								</div>
								<div className="info-item">
									<img src="/img/icons/origin.png" alt="" />
									<strong>Origin:</strong>
									{product?.productOrigin || 'N/A'}{' '}
								</div>
								<div className="info-item">
									<img src="/img/icons/gender.png" alt="" />
									{product?.productGender || 'N/A'}{' '}
								</div>
								<div className="info-item-options">
									<img src="/img/icons/options.png" alt="" />
									{listingOptions(product).map(option => <Typography key={option} variant="caption" display="block">{option}</Typography>)}
								</div>
							</Box>

							<Box className="detail-testimonial">
								<span>
									Available stock: <strong>{availableStock(product)} units</strong> (excluding reserved units)
								</span>
							</Box>
							<Divider />
							<Box className="detail-buttons">
								<Box className="calculate">
									<div onClick={() => setQuantity((prev) => Math.min(prev + 1, Math.max(1, Math.min(99, availableStock(product)))))}>+</div>
									<span>{quantity}</span>
									<div onClick={() => setQuantity((prev) => Math.max(prev - 1, 1))}>-</div>
								</Box>
								<Button variant="contained" color="success" disabled={availableStock(product)===0} onClick={handleAddClick}>
									<span>Add to Cart</span>
								</Button>
								<IconButton
									color="default"
									onClick={(e: any) => {
										e.stopPropagation();
										if (!user || !user._id) {
											sweetMixinErrorAlert('You must be logged in to like a product.');
											return;
										}
										if (product && product._id) {
											handleLikeClick(e);
										}
									}}
									title={!user?._id ? 'Login required to like' : 'Like this product'}
								>
									{liked || product?.meLiked?.[0]?.myFavorite ? (
										<FavoriteIcon color="primary" className={glow ? 'glow' : ''} />
									) : (
										<FavoriteBorderIcon color={!user?._id ? 'disabled' : 'inherit'} />
									)}
								</IconButton>
							</Box>

							<Box className="detail-shipping-info">
								<Box className="detail-delivery-info">
									<img src="/img//icons/delivery.png" alt="" />
									<span>Ask the store about delivery options and times.</span>
								</Box>
								<Box className="detail-return-info">
									<img src="/img/icons/return.svg" alt="" />
									<span>Check return terms with the store before ordering.</span>
								</Box>
							</Box>
							<Box className="detail-meta-info">
								<Typography className="detail-seller">
									<img src="/img/icons/seller.png" alt="Seller Icon" />
									<span className="label">Seller:</span>
									<Link href={{ pathname: '/store/detail', query: { id: product?.memberId } }}>
										{product?.memberData?.memberNick}
									</Link>
								</Typography>

								<Typography className="detail-created-at">
									<img src="/img/icons/calendar.png" alt="Listed On Icon" />
									<span className="label">Listed On:</span>
									{product?.createdAt ? moment(product?.createdAt).format('YYYY-MM-DD') : 'N/A'}
								</Typography>
							</Box>
						</Stack>
					</Stack>

					<Stack sx={{ p: 2 }}><Typography variant="h6">Store location</Typography><Typography>Physical address not verified. Ask the store for details.</Typography></Stack>
					<Stack className={'review-wrapper'}>
						{/* Top review count */}
						<Stack className={'review-cnt'}>
							<Typography className={'reviews'}>{commentTotal} comments</Typography>
						</Stack>

						{/* Review list + leave review (side by side) */}
						<Stack className={'review-section'}>
							<Stack className={'review-list'}>
								{/* Show reviews if available */}
								{commentTotal > 0 ? (
									productComments?.map((comment: Comment) => (
										<Review
											key={comment._id}
											comment={comment}
											userId={user?._id}
											onEdit={async (id, content) => {
												await updateComment({
													variables: { input: { _id: id, commentContent: content } },
												});
												await getCommentsRefetch({ input: commentInquiry });
											}}
											onDelete={async (id) => {
												await removeComment({
													variables: { commentId: id },
												});
												await getCommentsRefetch({ input: commentInquiry });
											}}
										/>
									))
								) : (
									/* Show empty message if no reviews */
									<Box className={'empty-review'}>
										<img src="/img/icons/empty.png" alt="No Reviews" />
										<span>Be the first!</span>
										<strong>There are no reviews for this product yet.</strong>
										<p>Your feedback is valuable. Please leave a review to help others know more about this product.</p>
									</Box>
								)}
							</Stack>

							{/* Right side: Leave review form */}
							<Stack className={'leave-review-config'}>
								<Typography className={'main-title'}>Leave A Review</Typography>
								<Typography className={'review-title'}>Review</Typography>
								<textarea
									onChange={({ target: { value } }: any) => {
										setInsertCommentData({ ...insertCommentData, commentContent: value });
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
										</svg>
									</Button>
								</Box>
							</Stack>
						</Stack>

						{/* Pagination only when there are reviews */}
						{commentTotal > 0 && (
							<Box component={'div'} className={'pagination-box'}>
								<MuiPagination
									page={commentInquiry.page}
									count={Math.ceil(commentTotal / commentInquiry.limit)}
									onChange={commentPaginationChangeHandler}
									shape="rounded"
									siblingCount={1}
									boundaryCount={1}
								/>
							</Box>
						)}
					</Stack>

					{destinationProducts.length !== 0 && (
						<Stack className="similar-products-config">
							<Stack className="title-pagination-box">
								<Stack className="title-box">
									<Typography className="main-title">Exquisite Selections</Typography>
									<Typography className="sub-title">
										Curated treasures chosen to complement your refined taste
									</Typography>
								</Stack>
							</Stack>

							<Stack className="cards-box">
								<Swiper
									modules={[Autoplay, Navigation, Pagination]}
									className="similar-products-config-swiper"
									slidesPerView={2}
									spaceBetween={20}
									centeredSlides={false}
									navigation={{
										nextEl: '.similar-products-config-next',
										prevEl: '.similar-products-config-prev',
									}}
									pagination={{
										el: '.similar-products-config-pagination',
										clickable: true,
									}}
								>
									{destinationProducts.map((product) => (
										<SwiperSlide className="similar-products-config-slide" key={product._id}>
											<ProductBigCard product={product} likeProductHandler={likeProductHandler} />
										</SwiperSlide>
									))}
								</Swiper>
							</Stack>
						</Stack>
					)}
				</div>
			</div>
		);
	}
};

ProductDetail.defaultProps = {
	initialComment: {
		page: 1,
		limit: 5,
		sort: 'createdAt',
		direction: 'DESC',
		search: {
			commentRefId: '',
		},
	},
};

export default withLayoutFull(ProductDetail);
