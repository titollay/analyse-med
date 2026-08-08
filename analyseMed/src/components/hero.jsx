import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import Button from "../commont/btnScroll";
import SearchInput from "./SearchInput";
import pillsImage from "../assets/pills.png";
// import mediImage from "../assets/medi.png";

const item = {
  hidden: { opacity: 0, y: 32 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
  },
};

export default function Hero() {
  const navigate = useNavigate();

  const handleForgeClick = () => {
    navigate("/login");
  };
  return (
    <>
      <style>{`
        .hero-root {
          font-family: 'DM Sans', sans-serif;
        }

        .hero-btn-primary {
          position: relative;
          overflow: hidden;
          display: inline-block;
          padding: 13px 36px;
          background: #ffffff;
          color: #5C74D2;
          font-family: 'DM Sans', sans-serif;
          font-size: 0.85rem;
          font-weight: 600;
          letter-spacing: 0.05em;
          text-transform: uppercase;
          text-decoration: none;
          border-radius: 8px;
          transition: all 0.35s ease;
          white-space: nowrap;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
        }

        .hero-btn-primary:hover {
          transform: translateY(-2px);
          box-shadow: 0 15px 30px rgba(0,0,0,0.15);
          background: #f8fafc;
        }
      `}</style>
      <section
        className="hero-root min-h-screen flex flex-col justify-center relative font-poppins z-0 overflow-hidden bg-[var(--bg-alt)] px-8 xl:py-14 lg:py-28 lg:px-10 sm:px-8 xl:px-14 py-24 sm:py-28"
      >
        {/* Slanted Background Wrapper */}
        <div 
          className="absolute inset-0 z-0"
          style={{
            background: '#0284C7',
            transform: 'skewY(-5deg)',
            transformOrigin: 'top left',
            height: '110%',
            top: '-10%',
            width: '100%'
          }}
        />

        {/* Pills Image */}
        <motion.img
          initial={{ opacity: 0, x: 100 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, delay: 0.3 }}
          src={pillsImage}
          alt="Pills"
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-1/3 max-w-xs sm:max-w-sm md:max-w-md xl:max-w-lg"
          style={{
            transform: 'translateY(-50%) rotate(-10deg)',
          }}
        />

        {/* Medi Image */}
        {/* <motion.img
          initial={{ opacity: 0, x: -100 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, delay: 0.5 }}
          src={mediImage}
          alt="Medical"
          className="absolute  left-0 top-1/2 -translate-y-1/2 z-10 w-1/5 max-w-[80px] sm:max-w-xs md:max-w-sm xl:max-w-sm"
          style={{
            transform: 'translateY(-50%) rotate(10deg)',
            filter: 'hue-rotate(180deg) saturate(1.2)',
          }}
        /> */}

        <div className="relative z-20 flex flex-col items-center justify-center m-auto max-w-7xl px-8 gap-10">
          <motion.div
            variants={item}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="text-center space-y-6"
          >
            <motion.h1
              variants={item}
              className="display text-white text-4xl sm:text-5xl xl:text-6xl font-light leading-[1.08]"
            >
              <span className="text-white font-bold not-italic">
                MedDora
              </span>
              , Votre Guide Médicament.
            </motion.h1>

            <motion.p
              variants={item}
              className="xl:text-lg lg:text-sm font-medium text-white/70"
            >
              Recherchez des médicaments par nom commercial, substance active, ou trouvez des alternatives moins chères. Informations fiables et à jour.
            </motion.p>

            <motion.div
              variants={item}
              className="mt-8 mb-12"
            >
              <SearchInput />
            </motion.div>

            <motion.div
              variants={item}
              className="mt-4"
            >
              <button
                onClick={handleForgeClick}
                className="hero-btn-primary"
              >
                Rechercher
              </button>
            </motion.div>
          </motion.div>
        </div>

        <div className="flex justify-center mb-8 items-center">
          <Button />
        </div>
      </section>
    </>
  );
}
