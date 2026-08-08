import NavBar          from "../components/navbar";
import Footer          from "../components/footer";
import Hero            from "../components/hero";
import About           from "../components/about";
import Services        from "../components/services";
import Testimonials    from "../components/testimonials";
import Contact         from "../components/contact";

export default function Home() {
    return (
        <div>
            <NavBar />
            <Hero />
            <About />
            <Services />
          
         
            <Testimonials />
            <Contact />
            <Footer />
        </div>
    );
}
