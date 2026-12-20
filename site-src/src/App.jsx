import HeroAndProductPreview from "./sections/hero-and-product-preview/App.jsx";
import "./sections/hero-and-product-preview/style.css";
import CustomerLogos from "./sections/customer-logos/App.jsx";
import "./sections/customer-logos/style.css";
import OneInboxAcrossChannels from "./sections/one-inbox-across-channels/App.jsx";
import "./sections/one-inbox-across-channels/style.css";
import CompleteHelpDesk from "./sections/complete-help-desk/App.jsx";
import "./sections/complete-help-desk/style.css";
import FibiAiAgent from "./sections/fibi-ai-agent/App.jsx";
import "./sections/fibi-ai-agent/style.css";
import SocialbuTestimonial from "./sections/socialbu-testimonial/App.jsx";
import "./sections/socialbu-testimonial/style.css";
import ProactiveSupport from "./sections/proactive-support/App.jsx";
import "./sections/proactive-support/style.css";
import ElementorTestimonial from "./sections/elementor-testimonial/App.jsx";
import "./sections/elementor-testimonial/style.css";
import CustomerInsights from "./sections/customer-insights/App.jsx";
import "./sections/customer-insights/style.css";
import LovableTestimonial from "./sections/lovable-testimonial/App.jsx";
import "./sections/lovable-testimonial/style.css";
import Integrations from "./sections/integrations/App.jsx";
import "./sections/integrations/style.css";
import SupportAtScale from "./sections/support-at-scale/App.jsx";
import "./sections/support-at-scale/style.css";
import SecurityAndDataProtection from "./sections/security-and-data-protection/App.jsx";
import "./sections/security-and-data-protection/style.css";
import CustomerStories from "./sections/customer-stories/App.jsx";
import "./sections/customer-stories/style.css";
import Pricing from "./sections/pricing/App.jsx";
import "./sections/pricing/style.css";
import ClosingCallToAction from "./sections/closing-call-to-action/App.jsx";
import "./sections/closing-call-to-action/style.css";
import Footer from "./sections/footer/App.jsx";
import "./sections/footer/style.css";

export default function App() {
  return (
    <>
      <div className="hero-and-product-preview-root">
        <HeroAndProductPreview />
      </div>
      <div className="customer-logos-root">
        <CustomerLogos />
      </div>
      <div className="one-inbox-across-channels-root">
        <OneInboxAcrossChannels />
      </div>
      <div className="complete-help-desk-root">
        <CompleteHelpDesk />
      </div>
      <div className="fibi-ai-agent-root">
        <FibiAiAgent />
      </div>
      <div className="socialbu-testimonial-root">
        <SocialbuTestimonial />
      </div>
      <div className="proactive-support-root">
        <ProactiveSupport />
      </div>
      <div className="elementor-testimonial-root">
        <ElementorTestimonial />
      </div>
      <div className="customer-insights-root">
        <CustomerInsights />
      </div>
      <div className="lovable-testimonial-root">
        <LovableTestimonial />
      </div>
      <div className="integrations-root">
        <Integrations />
      </div>
      <div className="support-at-scale-root">
        <SupportAtScale />
      </div>
      <div className="security-and-data-protection-root">
        <SecurityAndDataProtection />
      </div>
      <div className="customer-stories-root">
        <CustomerStories />
      </div>
      <div className="pricing-root">
        <Pricing />
      </div>
      <div className="closing-call-to-action-root">
        <ClosingCallToAction />
      </div>
      <div className="footer-root">
        <Footer />
      </div>
    </>
  );
}
