"use client";

import { useState } from "react";
import { submitFeedback } from "@/app/actions/feedback";
import { MapPin, Phone, Mail, Star } from "lucide-react";



export default function ContactPage() {
  const [rating, setRating] = useState(5);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("submitting");
    const formData = new FormData(e.currentTarget);
    formData.append("rating", rating.toString());

    const result = await submitFeedback(formData);

    if (result.error) {
      setStatus("error");
      setErrorMessage(result.error);
    } else {
      setStatus("success");
      (e.target as HTMLFormElement).reset();
      setRating(5);
    }
  };

  const testimonials = [
    {
      name: "Rajashree Ashtekar",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "I had ordered a ready to wear saree and purchased a normal saree form Sareekraft both the sarees are elegant and beautiful at reasonable prices. Ready to wear saree was stitched as per my size and delivered to me on time. very prompt and quality service.",
      img: "https://dummyimage.com/109x109",
    },
    {
      name: "Anagha Halbe",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "The saree is so easy to wear. Liked it a lot. Makes life easy when wearing saree. Would definitely recommend.",
      img: "https://dummyimage.com/109x109",
    },
    {
      name: "Tanvi Dashasahastra",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "This saree exceeded my expectations! The quality and stitching are perfect, and the design has such a modern yet traditional vibe. SareeKraft has truly mastered elegance!",
      img: "https://dummyimage.com/106x106",
    },
    {
      name: "Sneha Dixit",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐",
      text: "I absolutely loved my SareeKraft saree! The fabric is soft, lightweight, and so comfortable to wear all day. The colors are even more vibrant in person — I got so many compliments at my cousin's wedding!",
      img: "https://dummyimage.com/107x107",
    },
    {
      name: "Mrummai Dixit",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "The detailing and craftsmanship are just beautiful. It arrived quickly, nicely packed, and looked even better than the photos. SareeKraft is now my go-to saree brand!",
      img: "https://dummyimage.com/108x108",
    },
    {
      name: "Prachiti Sonawane",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "Very beautiful collection of ready-to-wear sarees.",
      img: "https://dummyimage.com/109x109",
    },
    {
      name: "Taranga Joshi",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "Nice collection",
      img: "https://dummyimage.com/109x109",
    },
    {
      name: "Kasturi Nakhe",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "Best product...Extremly happy with the quality and excellent stiching,on time delivery good packaging,Too good saree,very easy to wear 👌 Thank you so much...",
      img: "https://dummyimage.com/109x109",
    },
    {
      name: "Geeta Marathe",
      role: "Our Happy Customer",
      stars: "⭐⭐⭐⭐⭐",
      text: "Highly recommended. Excellent workmanship Innovative idea. All the best for your way ahead",
      img: "https://dummyimage.com/109x109",
    },
    
  ];


  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center mb-16">
        <h1 className="text-4xl font-serif font-bold text-gray-900 dark:text-white mb-4">Contact Us</h1>
        <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
          We&apos;d love to hear from you. Whether you have a question about our collections, sizing, or just want to share your Sareekraft experience.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-24">
        {/* Contact Info */}
        <div>
          <h2 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-8">Get In Touch</h2>

          <div className="space-y-8">
            <div className="flex items-start gap-4">
              <div className=" dark:bg-amber-900/30 p-3 rounded-full text-amber-600">
                {/* <MapPin className="h-6 w-6" /> */}
              </div>
              {/* <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Our Location</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  B-35 Old Munjal Nagar Near <br /> Amar Mahal Signal Chembur<br />
                  Mumbai, Maharashtra 400001
                </p>
              </div> */}
            </div>

            {/* <div className="flex items-start gap-4">
              <div className="bg-amber-100 dark:bg-amber-900/30 p-3 rounded-full text-amber-600">
                <Phone className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Phone</h3>
                <p className="text-gray-600 dark:text-gray-400">+91 8080674236</p>
                <p className="text-sm text-gray-500 mt-1">Mon-Sat from 10am to 7pm</p>
              </div>
            </div> */}

            <div className="flex items-start gap-4">
              <div className="bg-amber-100 dark:bg-amber-900/30 p-3 rounded-full text-amber-600">
                <Mail className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Email</h3>
                <p className="text-gray-600 dark:text-gray-400">sareekraft25@gmail.com</p>
              </div>
            </div>
          </div>
        </div>

        {/* Feedback Form */}
        <div className="bg-white dark:bg-gray-900 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
          <h2 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-6">Leave Feedback</h2>

          {status === "success" ? (
            <div className="bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-400 p-4 rounded-lg text-center">
              <h3 className="font-bold mb-2">Thank you!</h3>
              <p>Your feedback has been successfully submitted. We appreciate your input.</p>
              <button
                onClick={() => setStatus("idle")}
                className="mt-4 text-green-700 dark:text-green-500 font-medium hover:underline"
              >
                Submit another
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {status === "error" && (
                <div className="bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-400 p-4 rounded-lg text-sm">
                  {errorMessage}
                </div>
              )}

              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Name</label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  required
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white dark:bg-gray-950"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  required
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white dark:bg-gray-950"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Rating</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="focus:outline-none focus:ring-2 focus:ring-amber-500 rounded-full p-1"
                    >
                      <Star className={`h-8 w-8 ${star <= rating ? "fill-amber-500 text-amber-500" : "text-gray-300 dark:text-gray-600"}`} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="message" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Message</label>
                <textarea
                  id="message"
                  name="message"
                  rows={4}
                  required
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white dark:bg-gray-950 resize-none"
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={status === "submitting"}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-70 flex justify-center"
              >
                {status === "submitting" ? (
                  <span className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  "Submit Feedback"
                )}
              </button>
            </form>
          )}
        </div>
      </div>

      <section className="text-gray-600 dark:text-gray-300 body-font">
        <div className="container px-5 py-16 mx-auto">
          <h1 className="text-3xl font-serif font-bold text-gray-900 dark:text-white mb-12 text-center">
            Our Happy Customers
          </h1>

          <div className="flex flex-wrap -m-4">
            {testimonials.map((item, index) => (
              <div key={index} className="p-4 md:w-1/2 lg:w-1/3 w-full">
                <div className="h-full bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-8 rounded-xl">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="currentColor"
                    className="block w-5 h-5 text-gray-400 mb-4"
                    viewBox="0 0 975.036 975.036"
                    aria-hidden="true"
                  >
                    <path d="M925.036 57.197h-304c-27.6 0-50 22.4-50 50v304c0 27.601 22.4 50 50 50h145.5c-1.9 79.601-20.4 143.3-55.4 191.2-27.6 37.8-69.399 69.1-125.3 93.8-25.7 11.3-36.8 41.7-24.8 67.101l36 76c11.6 24.399 40.3 35.1 65.1 24.399 66.2-28.6 122.101-64.8 167.7-108.8 55.601-53.7 93.7-114.3 114.3-181.9 20.601-67.6 30.9-159.8 30.9-276.8v-239c0-27.599-22.401-50-50-50zM106.036 913.497c65.4-28.5 121-64.699 166.9-108.6 56.1-53.7 94.4-114.1 115-181.2 20.6-67.1 30.899-159.6 30.899-277.5v-239c0-27.6-22.399-50-50-50h-304c-27.6 0-50 22.4-50 50v304c0 27.601 22.4 50 50 50h145.5c-1.9 79.601-20.4 143.3-55.4 191.2-27.6 37.8-69.4 69.1-125.3 93.8-25.7 11.3-36.8 41.7-24.8 67.101l35.9 75.8c11.601 24.399 40.501 35.2 65.301 24.399z" />
                  </svg>

                  <p className="leading-relaxed mb-6">
                    {item.stars}
                    <br />
                    “{item.text}”
                  </p>

                  <div className="inline-flex items-center">
                    
                    <span className="flex-grow flex flex-col pl-4">
                      <span className="title-font font-medium text-gray-900 dark:text-white">
                        {item.name}
                      </span>
                      <span className="text-gray-500 text-sm">{item.role}</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          
        </div>
      </section>

    </div>
  );
}
