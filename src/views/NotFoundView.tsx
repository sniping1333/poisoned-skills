import { Link } from 'react-router-dom';
import { FlaskMark } from '../components/navigation/FlaskMark';

export default function NotFoundView() {
  return (
    <div className="grid h-full place-items-center px-6 text-center">
      <div>
        <FlaskMark size={40} liquid={0.12} className="mx-auto opacity-70" />
        <h1 className="t-section mt-6">This page could not be found.</h1>
        <p className="mt-3 text-[15px] text-body">The address may be mistyped, or the research view may have moved.</p>
        <Link to="/" className="t-ui mt-6 inline-flex rounded-md border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-accent hover:border-accent">
          Return to the research overview
        </Link>
      </div>
    </div>
  );
}
