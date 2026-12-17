import { formatRelativeDate } from '@/lib/helpers/date';

export const ProductPostedDate = async ({
  posted,
}: {
  posted: string | null;
}) => {
  const postedDate = formatRelativeDate(posted, { addSuffix: true });

  if (!postedDate) return null;

  return (
    <p className='label-md text-secondary'>
      Posted: {postedDate}
    </p>
  );
};
