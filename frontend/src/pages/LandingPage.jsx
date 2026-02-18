import {
  Calendar,
  Users,
  BarChart3,
  Shield,
  Clock,
  Star,
  CheckCircle,
  ArrowRight,
  Menu,
  X,
} from "lucide-react";

import React from "react";
import { useNavigate } from "react-router-dom";

export default function LandingPage({ onGetStarted }) {
  const navigate = useNavigate();
  React.useEffect(() => {
    if (localStorage.getItem("accessToken")) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);
  return (
    <div className="min-h-screen bg-white">
      {/* Navigation */}
      <header className="bg-white shadow-sm py-4">
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <a
            href="#"
            className="text-2xl font-bold text-teal-600 rounded-lg p-2 hover:bg-slate-100 transition duration-300"
          >
            DentalNote.ai
          </a>

          <div className="hidden md:flex space-x-6">
            <a
              href="#features"
              className="text-slate-700 hover:text-teal-600 font-medium transition duration-300"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="text-slate-700 hover:text-teal-600 font-medium transition duration-300"
            >
              How It Works
            </a>
            <a
              href="#testimonials"
              className="text-slate-700 hover:text-teal-600 font-medium transition duration-300"
            >
              Testimonials
            </a>
            <a
              href="#contact"
              className="text-slate-700 hover:text-teal-600 font-medium transition duration-300"
            >
              Contact
            </a>
          </div>

          <div className="hidden md:flex space-x-4">
            <button
              className="px-5 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 transition duration-300 font-medium"
              onClick={() => (window.location.href = "/login")}
            >
              Sign In
            </button>
            <button
              className="px-5 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition duration-300 font-medium shadow-md"
              onClick={() => (window.location.href = "/login")}
            >
              Get Started
            </button>
          </div>

          <div className="md:hidden">
            <button
              type="button"
              className="text-slate-700 hover:text-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500 rounded-md p-2"
            >
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative bg-gradient-to-br from-teal-500 to-teal-700 text-white py-20 md:py-32 overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            {/* Background Pattern (Subtle) */}
            <svg
              className="w-full h-full"
              fill="none"
              viewBox="0 0 100 100"
              preserveAspectRatio="xMidYMid slice"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern
                  id="pattern-circles"
                  x="0"
                  y="0"
                  width="10"
                  height="10"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="5" cy="5" r="1.5" fill="rgba(255,255,255,0.1)" />
                </pattern>
              </defs>
              <rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill="url(#pattern-circles)"
              />
            </svg>
          </div>
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight tracking-tight mb-6">
              DentalNote.ai: Revolutionize Your Clinical Documentation
            </h1>
            <p className="text-lg sm:text-xl lg:text-2xl mb-10 max-w-4xl mx-auto opacity-90">
              Leverage AI to create accurate, efficient, and compliant dental
              notes. Focus more on patients, less on paperwork.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button
                onClick={onGetStarted}
                className="inline-flex items-center justify-center px-8 py-3 border border-transparent text-base font-semibold rounded-lg shadow-lg text-teal-700 bg-white hover:bg-gray-100 transition duration-300 sm:text-lg"
              >
                Get Started Free
              </button>
              <button className="inline-flex items-center justify-center px-8 py-3 border border-white text-base font-semibold rounded-lg text-white hover:bg-white hover:text-teal-600 transition duration-300 sm:text-lg">
                Request a Demo
              </button>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-16 bg-slate-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-800 mb-4">
              Powerful Features for Modern Dentistry
            </h2>
            <p className="text-lg text-slate-600 mb-12 max-w-3xl mx-auto">
              Designed to simplify your workflow, improve accuracy, and ensure
              compliance.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {/* Feature 1: AI-Powered Note Generation */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m1.636 6.364l-.707-.707M12 21v-1m-6.364-1.636l.707-.707M18 9v4.5M12 9v7.5m-6 0H6"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  AI-Powered Note Generation
                </h3>
                <p className="text-slate-600">
                  Effortlessly convert dictated clinical observations into
                  structured, professional dental notes. Reduce manual typing
                  and save valuable time.
                </p>
              </div>

              {/* Feature 2: Customizable Templates */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.586a2 2 0 012 2v1H9.663c-.158.02-.316.04-.474.06M12 18h.01M17 6h1a2 2 0 012 2v3.614A9.75 9.75 0 0112 18a9.75 9.75 0 01-8.584-5.386V8a2 2 0 012-2h3.614c.54-.035 1.053-.195 1.5-.455M16 12H4"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Customizable Note Templates
                </h3>
                <p className="text-slate-600">
                  Create and manage personalized templates with dynamic
                  placeholders and smart trigger keywords for consistent and
                  efficient documentation.
                </p>
              </div>

              {/* Feature 3: Secure Patient Records */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v3h8z"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Secure Patient Records
                </h3>
                <p className="text-slate-600">
                  Ensure the highest level of data security and privacy for all
                  patient information and clinical notes, compliant with
                  industry standards.
                </p>
              </div>

              {/* Feature 4: Intuitive User & Workplace Management */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 20h2a2 2 0 002-2V8a2 2 0 00-2-2h-2M7 20h2a2 2 0 002-2V8a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zm12-11h-2V7h2v2zM5 11h2V9H5v2zM12 4c.734 0 1.45.19 2.072.545A8.005 8.005 0 0012 4zM12 4c.734 0 1.45.19 2.072.545A8.005 8.005 0 0012 4z"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Streamlined Workplace Management
                </h3>
                <p className="text-slate-600">
                  Easily manage multiple dental practices and user roles,
                  ensuring seamless collaboration across your entire team.
                </p>
              </div>

              {/* Feature 5: Efficient Billing Integration */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 8h6m-5 0v5m-1-5v5m-1-5H5M15 9h5v6h-5m0 0v-6m0 6H9m-4 0v-6m-1 0h5m-1 0h1m-1 0h1m-1 0H4v6h5m1 0h1m-1 0h1m-1 0H9v-6m-4 0H4v6h5m-1 0h1m-1 0h1m-1 0H4m1 0H4v6h5m1 0h1m-1 0h1m-1 0H9v-6m-4 0H4v6h5m1 0h1m-1 0h1m-1 0H4m1 0H4v6h5m1 0h1m-1 0h1m-1 0H4m1 0H4v6h5m1 0h1m-1 0h1m-1 0H4m1 0H4v6h5m1 0h1m-1 0h1m-1 0H4"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Efficient Billing Integration
                </h3>
                <p className="text-slate-600">
                  Seamlessly integrate with Stripe for automated usage tracking
                  and simplified billing, ensuring accurate revenue management.
                </p>
              </div>

              {/* Feature 6: Product & Inventory Mapping */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-100 rounded-full p-4 mb-6">
                  <svg
                    className="h-10 w-10 text-teal-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 0010.320 0l3-9m-3 9V20m-3-10V4m0 10l3-9m-3 9l-3-9m3 9a5.002 5.002 0 0010.320 0l3-9M12 20h9"
                    />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Product &amp; Inventory Mapping
                </h3>
                <p className="text-slate-600">
                  Streamline inventory with custom product mappings, ensuring
                  accurate tracking of materials used in clinical procedures.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="py-16 bg-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-800 mb-4">
              How It Works
            </h2>
            <p className="text-lg text-slate-600 mb-12 max-w-3xl mx-auto">
              Simple steps to transform your note-taking process.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Step 1 */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-500 rounded-full h-16 w-16 flex items-center justify-center mb-6 text-white text-3xl font-bold shadow-lg">
                  1
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Dictate Your Notes
                </h3>
                <p className="text-slate-600">
                  Simply speak your clinical observations during or after your
                  patient appointments.
                </p>
              </div>

              {/* Step 2 */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-500 rounded-full h-16 w-16 flex items-center justify-center mb-6 text-white text-3xl font-bold shadow-lg">
                  2
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  AI Generates Draft
                </h3>
                <p className="text-slate-600">
                  Our AI engine processes your dictation, leveraging smart
                  templates and keywords to generate a structured draft.
                </p>
              </div>

              {/* Step 3 */}
              <div className="bg-white rounded-xl p-8 card-shadow flex flex-col items-center text-center">
                <div className="bg-teal-500 rounded-full h-16 w-16 flex items-center justify-center mb-6 text-white text-3xl font-bold shadow-lg">
                  3
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-3">
                  Review &amp; Finalize
                </h3>
                <p className="text-slate-600">
                  Quickly review, make any necessary adjustments, and finalize
                  your note. It's that easy.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Testimonials Section */}
        <section id="testimonials" className="py-16 bg-slate-50">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-800 mb-4">
              What Our Users Say
            </h2>
            <p className="text-lg text-slate-600 mb-12">
              Hear from dental professionals who have transformed their
              documentation workflow.
            </p>

            <div className="bg-white rounded-xl p-8 card-shadow relative">
              <p className="text-xl italic text-slate-700 mb-6 leading-relaxed">
                "DentalNote.ai has drastically cut down my administrative time,
                allowing me to focus more on patient care. The customizable
                templates are a game-changer!"
              </p>
              <p className="text-base font-semibold text-slate-800">
                &mdash; Dr. Emily Chen, General Dentist
              </p>
              <p className="text-sm text-slate-500">
                Bright Smiles Dental Clinic
              </p>
              {/* Quote icon for visual appeal */}
              <div className="absolute top-4 left-4 text-slate-200">
                <svg
                  className="h-12 w-12"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M12 15.004V12.99H9V15.004H12ZM15 15.004V12.99H12V15.004H15ZM17 15.004V12.99H14V15.004H17ZM12 9.996V7.992H9V9.996H12ZM15 9.996V7.992H12V9.996H15ZM17 9.996V7.992H14V9.996H17ZM12 4.996V2.992H9V4.996H12ZM15 4.996V2.992H12V4.996H15ZM17 4.996V2.992H14V4.996H17ZM12 19.996V17.992H9V19.996H12ZM15 19.996V17.992H12V19.996H15ZM17 19.996V17.992H14V19.996H17Z" />
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* Call to Action Section */}
        <section className="bg-teal-600 py-16 text-white text-center">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Ready to Transform Your Dental Practice?
            </h2>
            <p className="text-lg opacity-90 mb-10">
              Join countless dental professionals who are already benefiting
              from efficient, AI-powered note-taking.
            </p>
            <a
              href="#"
              className="inline-flex items-center justify-center px-8 py-4 border border-transparent text-lg font-semibold rounded-lg shadow-xl text-teal-700 bg-white hover:bg-gray-100 transition duration-300"
            >
              Start Your Free Trial Now
            </a>
          </div>
        </section>
      </main>

      {/* Footer Section */}
      <footer id="contact" className="bg-slate-800 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8 text-center md:text-left">
          <div>
            <h3 className="text-xl font-bold mb-4">DentalNote.ai</h3>
            <p className="text-slate-400">
              &copy; 2025 DentalNote.ai. All rights reserved.
            </p>
          </div>
          <div>
            <h3 className="text-xl font-bold mb-4">Quick Links</h3>
            <ul className="space-y-2">
              <li>
                <a
                  href="#features"
                  className="text-slate-400 hover:text-white transition duration-300"
                >
                  Features
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  className="text-slate-400 hover:text-white transition duration-300"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="#testimonials"
                  className="text-slate-400 hover:text-white transition duration-300"
                >
                  Testimonials
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-bold mb-4">Contact Us</h3>
            <p className="text-slate-400">
              Email:{" "}
              <a href="mailto:info@dentalnote.ai" className="hover:underline">
                info@dentalnote.ai
              </a>
            </p>
            <p className="text-slate-400">Phone: +1 (123) 456-7890</p>
            <div className="flex justify-center md:justify-start space-x-4 mt-4">
              {/* Placeholder for Social Media Icons */}
              <a href="#" className="text-slate-400 hover:text-white">
                <svg
                  className="h-6 w-6"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.765s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.765-1.75 1.765zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                </svg>
              </a>
              <a href="#" className="text-slate-400 hover:text-white">
                <svg
                  className="h-6 w-6"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.791-1.574 2.16-2.723-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.593 0-6.494 2.901-6.494 6.492 0 .511.056 1.01.164 1.493-5.391-.272-10.197-2.855-13.402-6.75-.556.958-.875 2.078-.875 3.326 0 2.253 1.146 4.249 2.887 5.421-.849-.026-1.649-.26-2.35-.647-.03.0-.06.0-.09.0-.03 2.964 2.105 5.43 4.881 5.993-.407.111-.838.17-1.284.17-.314 0-.622-.03-2.909-.279.775 2.434 3.013 4.218 5.698 4.269-2.004 1.57-4.525 2.508-7.262 2.508-.474 0-.946-.028-1.406-.083 2.585 1.666 5.64 2.641 8.956 2.641 10.155 0 15.669-8.402 15.669-15.666 0-.236-.005-.472-.015-.706.096-.067.192-.14.286-.219z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
