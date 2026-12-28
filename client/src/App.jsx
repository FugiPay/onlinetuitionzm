import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Tutorials from './pages/Tutorials.jsx';
import TutorialDetail from './pages/TutorialDetail.jsx';
import JoinRole, { JoinChooser } from './pages/Join.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Messages from './pages/Messages.jsx';
import TutorialEditor from './pages/TutorialEditor.jsx';
import PaymentComplete from './pages/PaymentComplete.jsx';
import Pricing from './pages/Pricing.jsx';
import Learn from './pages/Learn.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import VerifyEmail from './pages/VerifyEmail.jsx';
import { Privacy, Terms } from './pages/Legal.jsx';
import SubjectHub from './pages/SubjectHub.jsx';
import Activity from './pages/Activity.jsx';
import Admin from './pages/Admin.jsx';
import LiveClass from './pages/LiveClass.jsx';
import TakeTest from './pages/TakeTest.jsx';
import TestEditor from './pages/TestEditor.jsx';
import TestResults from './pages/TestResults.jsx';
import { useAuth } from './auth.jsx';
import Unsubscribe from './pages/Unsubscribe.jsx';

function Private({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="page container muted">Loading…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

// Sends /tutorials and /tutorials/:id (already shared publicly) to the /tuitions address, keeping any ?query.
function OldTuitionLink() {
  const { id } = useParams();
  const { search } = useLocation();
  return <Navigate replace to={`/tuitions${id ? `/${id}` : ''}${search}`} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="tuitions" element={<Tutorials />} />
        <Route path="tuitions/:id" element={<TutorialDetail />} />
        {/* Old addresses from before tutorials were called tuitions */}
        <Route path="tutorials" element={<OldTuitionLink />} />
        <Route path="tutorials/:id" element={<OldTuitionLink />} />
        <Route path="join" element={<JoinChooser />} />
        <Route path="join/:role" element={<JoinRole />} />
        <Route path="login" element={<Login />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="unsubscribe" element={<Unsubscribe />} />
        <Route path="terms" element={<Terms />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="learn" element={<Learn />} />
        <Route path="learn/:subject" element={<SubjectHub />} />
        <Route path="learn/:subject/:activity" element={<Activity />} />
        <Route path="dashboard/*" element={<Private><Dashboard /></Private>} />
        <Route path="messages" element={<Private><Messages /></Private>} />
        <Route path="messages/:id" element={<Private><Messages /></Private>} />
        <Route path="tests/new" element={<Private><TestEditor /></Private>} />
        <Route path="tests/:id/edit" element={<Private><TestEditor /></Private>} />
        <Route path="tests/:id/results" element={<Private><TestResults /></Private>} />
        <Route path="tests/:id" element={<Private><TakeTest /></Private>} />
        <Route path="live/:id" element={<Private><LiveClass /></Private>} />
        <Route path="admin/*" element={<Private><Admin /></Private>} />
        <Route path="teach/new" element={<Private><TutorialEditor /></Private>} />
        <Route path="teach/:id" element={<Private><TutorialEditor /></Private>} />
        <Route path="payment/complete" element={<Private><PaymentComplete /></Private>} />
        <Route path="*" element={<div className="page container"><h1>Page not found</h1></div>} />
      </Route>
    </Routes>
  );
}
