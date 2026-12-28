import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BackToReservationButton from "@/components/BackToReservationButton";

export const metadata: Metadata = {
  title: "Customer Terms and Conditions",
  description:
    "Court Booking Terms & Conditions and Facility Policies for EZ DINK Pickleball Hub.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      {/* Deep Navy Banner */}
      <section className="bg-[#0F2557] text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-6 h-[1px] bg-blue-300/60" />
            <span className="text-[11px] font-bold tracking-[0.25em] text-[#93C5FD] uppercase">
              EZ DINK PICKLEBALL HUB
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Court Booking Terms &amp; Conditions
          </h1>
          <p className="mt-2 text-base sm:text-lg text-blue-100/90">
            Please read these Terms &amp; Conditions carefully before proceeding
            with your reservation and payment.
          </p>
        </div>
      </section>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <BackToReservationButton />
        </div>

        <article className="bg-white rounded-3xl border border-stone-200 shadow-sm p-6 sm:p-10 space-y-6 text-sm sm:text-base text-stone-700 leading-relaxed">
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-bold">
            Note that once payment is sent and booking is confirmed, payment is
            non-refundable.
          </div>

          <p>
            By making a reservation and completing payment through our online
            booking platform, you acknowledge that you have read, understood,
            and agreed to the following terms.
          </p>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              1. BOOKING AND PAYMENT
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                All court reservations must be made through our official online
                booking platform.
              </li>
              <li>
                Full payment is required to confirm and secure a reservation.
              </li>
              <li>
                A booking is considered confirmed only after successful payment
                and receipt of booking confirmation.
              </li>
              <li>
                Customers are responsible for ensuring that their selected date,
                time, and court are correct before completing payment.
              </li>
              <li>Reservations are subject to availability.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              2. CANCELLATIONS, REFUNDS AND RESCHEDULING
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                All confirmed bookings are non-refundable and non-transferable.
                Once payment has been successfully completed, cancellations
                initiated by the customer will not qualify for a refund.
              </li>
              <li>
                Failure to show up for a reservation (no-show) will result in
                forfeiture of the booking fee.
              </li>
              <li>
                Customers who arrive late will not be entitled to an extension
                of their reserved playing time. The reservation will still end
                at the originally scheduled time.
              </li>
              <li>
                Requests for rescheduling must be made at least [24 hours]
                before the scheduled booking and are subject to management
                approval and court availability.
              </li>
              <li>
                Management reserves the right to cancel or reschedule bookings
                due to unforeseen circumstances, facility issues, unsafe playing
                conditions, or events beyond our reasonable control. In such
                cases, customers will be offered an appropriate alternative
                arrangement, such as rescheduling or a refund, as applicable.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              3. ASSUMPTION OF RISK AND PERSONAL SAFETY
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Pickleball is a physical sporting activity that involves
                inherent risks, including slips, falls, collisions, muscle
                strains, sprains, and other injuries.
              </li>
              <li>
                Customers acknowledge and voluntarily accept the ordinary risks
                associated with participating in pickleball and using the
                facility.
              </li>
              <li>
                Customers are responsible for assessing their own physical
                fitness and ensuring that they are physically capable of
                participating.
              </li>
              <li>
                Customers are encouraged to warm up properly and use appropriate
                sports attire and footwear.
              </li>
              <li>
                Customers must immediately inform management of any injury,
                accident, or unsafe condition.
              </li>
              <li>
                Our facility shall not be held responsible for injuries,
                accidents, or damages arising from the ordinary risks of
                gameplay or the customer&apos;s own actions, except where
                liability cannot legally be excluded.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              4. PERSONAL BELONGINGS
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Customers are solely responsible for their personal belongings,
                including but not limited to mobile phones, wallets, bags,
                paddles, shoes, and other valuables.
              </li>
              <li>
                Management shall not be responsible for any lost, misplaced,
                stolen, or damaged personal belongings within the facility,
                except where liability is imposed by applicable law.
              </li>
              <li>Customers are advised not to leave valuables unattended.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              5. FACILITY RULES AND PROPER CONDUCT
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                All customers and guests must observe proper conduct and respect
                fellow players, staff, and other facility users.
              </li>
              <li>
                Proper sports attire and appropriate non-marking court shoes are
                required.
              </li>
              <li>
                Running, roughhousing, fighting, abusive language, harassment,
                and disruptive behavior are strictly prohibited.
              </li>
              <li>
                Smoking, illegal substances, and intoxicated or disorderly
                behavior are not permitted within the facility.
              </li>
              <li>
                Customers must follow all instructions and safety guidelines
                issued by management and staff.
              </li>
              <li>
                Management reserves the right to refuse entry or remove any
                individual who violates facility rules or behaves in a manner
                that threatens the safety, comfort, or enjoyment of others,
                without a refund where permitted by law.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              6. COURT USAGE AND TIME LIMITS
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Customers may only use the court during their confirmed
                reservation period.
              </li>
              <li>
                Playing time must end promptly at the scheduled reservation time
                to accommodate subsequent bookings.
              </li>
              <li>
                Customers must vacate the court promptly after their session.
              </li>
              <li>
                Customers are responsible for ensuring that their guests and
                fellow players also follow facility rules.
              </li>
              <li>
                Any additional playing time is subject to availability and must
                be approved and paid for through management.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              7. DAMAGE TO PROPERTY AND EQUIPMENT
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Customers shall be held responsible for any damage to the
                facility, court surfaces, equipment, furniture, or other
                property caused by their intentional actions, misuse, or
                negligence.
              </li>
              <li>
                The cost of repair or replacement of damaged property may be
                charged to the responsible customer.
              </li>
              <li>
                Customers must immediately report any damage or malfunction they
                notice during their visit.
              </li>
              <li>
                Unauthorized movement, misuse, or removal of facility equipment
                is prohibited.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              8. MINORS AND CHILDREN
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Minors must be accompanied or supervised by a responsible adult.
              </li>
              <li>
                Parents or guardians are responsible for the conduct, safety,
                and supervision of the minors under their care.
              </li>
              <li>
                Management reserves the right to restrict unsupervised minors
                from using the facility.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              9. MANAGEMENT RIGHTS
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Management reserves the right to enforce facility rules and take
                reasonable measures to maintain a safe, clean, and enjoyable
                environment.
              </li>
              <li>
                Management may refuse service to individuals who repeatedly
                violate facility policies, engage in misconduct, or pose a
                safety risk to others.
              </li>
              <li>
                Management reserves the right to modify facility rules and
                policies when necessary. Any material changes to booking terms
                will be communicated to customers and will not retroactively
                alter confirmed bookings unless required by law.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
              10. ACCEPTANCE OF TERMS
            </h2>
            <p>
              By proceeding with an online reservation and completing payment, the
              customer confirms that:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                They have read and understood these Terms &amp; Conditions.
              </li>
              <li>They agree to comply with all facility rules and policies.</li>
              <li>
                They understand and accept the ordinary risks associated with
                playing pickleball.
              </li>
              <li>
                They understand the cancellation, no-show, and refund policies.
              </li>
              <li>
                They accept responsibility for the conduct of the guests
                included in their reservation.
              </li>
            </ul>
          </section>

          <p className="font-bold text-[#0F2557] pt-2">
            Thank you for choosing our facility! We appreciate your cooperation
            in helping us maintain a safe, enjoyable, and welcoming environment
            for everyone.
          </p>
        </article>
      </main>

      <Footer />
    </div>
  );
}
