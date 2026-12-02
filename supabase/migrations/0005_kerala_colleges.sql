-- ============================================================================
-- CampusBlood - 0005_kerala_colleges.sql
-- Adds location & category to public.organizations and seeds all 143 active
-- Engineering (B.Tech) Colleges in Kerala (1 row per college).
-- Closed/converted colleges are excluded.
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'college';

-- Prevent duplicate college entries on re-run
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'organizations_name_location_unique'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_name_location_unique UNIQUE (name, location);
  END IF;
END;
$$;

-- Allow longer college names if needed (existing check is 2..120; widen safely to 200)
ALTER TABLE public.donors
  DROP CONSTRAINT IF EXISTS donors_campus_name_check;

ALTER TABLE public.donors
  ADD CONSTRAINT donors_campus_name_check
  CHECK (char_length(trim(campus_name)) BETWEEN 2 AND 200);

INSERT INTO public.organizations (name, location, category, campuses, eligibility_days, duplicate_request_window_minutes)
VALUES
  -- Central government institutions (4)
  ('National Institute of Technology Calicut (NITC)', 'Kozhikode', 'Central Government', ARRAY['Main Campus'], 90, 60),
  ('Indian Institute of Space Science and Technology (IIST)', 'Thiruvananthapuram', 'Central Government', ARRAY['Main Campus'], 90, 60),
  ('Indian Institute of Information Technology Kottayam (IIITK)', 'Kottayam', 'Central Government', ARRAY['Main Campus'], 90, 60),
  ('Indian Institute of Technology Palakkad (IIT Palakkad)', 'Palakkad', 'Central Government', ARRAY['Main Campus'], 90, 60),

  -- Government engineering colleges (12)
  ('College of Engineering, Trivandrum (CET)', 'Thiruvananthapuram', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Thrissur', 'Thrissur', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Thangal Kunju Musaliar College of Engineering (TKMCE)', 'Kollam', 'Government', ARRAY['Main Campus'], 90, 60),
  ('NSS College of Engineering', 'Palakkad', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Mar Athanasius College of Engineering (MACE)', 'Kothamangalam, Ernakulam', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government College of Engineering, Kannur', 'Kannur', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Rajiv Gandhi Institute of Technology (RIT)', 'Kottayam', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Sreekrishnapuram', 'Palakkad', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Barton Hill', 'Thiruvananthapuram', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Kozhikode', 'Kozhikode', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Wayanad', 'Mananthavady, Wayanad', 'Government', ARRAY['Main Campus'], 90, 60),
  ('Government Engineering College, Idukki', 'Idukki', 'Government', ARRAY['Main Campus'], 90, 60),

  -- Other government-controlled colleges: IHRD, CAPE, LBS, Transport Dept (22)
  ('Government Model Engineering College (MEC)', 'Ernakulam', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Chengannur', 'Chengannur', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Attingal', 'Attingal', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Cherthala', 'Cherthala', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Kallooppara', 'Kallooppara', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Karunagappally', 'Karunagappally', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Kottarakkara', 'Kottarakkara', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Poonjar', 'Poonjar', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Munnar', 'Munnar', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Adoor', 'Adoor', 'Government-Controlled (IHRD)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Aranmula', 'Aranmula', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Kidangoor', 'Kidangoor', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering and Management Punnapra', 'Punnapra', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Pathanapuram', 'Pathanapuram', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Perumon', 'Perumon', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Thalassery', 'Thalassery', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Trikaripur', 'Trikaripur', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Vatakara', 'Vatakara', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering Muttathara', 'Muttathara', 'Government-Controlled (CAPE)', ARRAY['Main Campus'], 90, 60),
  ('LBS College of Engineering', 'Kasaragod', 'Government-Controlled (LBS)', ARRAY['Main Campus'], 90, 60),
  ('LBS Institute of Technology for Women', 'Poojappura, Thiruvananthapuram', 'Government-Controlled (LBS)', ARRAY['Main Campus'], 90, 60),
  ('Sree Chitra Thirunal College of Engineering (SCTCE)', 'Thiruvananthapuram', 'Government-Controlled', ARRAY['Main Campus'], 90, 60),

  -- University and deemed-university colleges (7)
  ('School of Engineering, CUSAT', 'Kochi', 'University', ARRAY['Main Campus'], 90, 60),
  ('Cochin University College of Engineering Kuttanad', 'Alappuzha', 'University', ARRAY['Main Campus'], 90, 60),
  ('Calicut University Institute of Engineering and Technology (CUIET)', 'Thenhipalam, Malappuram', 'University', ARRAY['Main Campus'], 90, 60),
  ('University College of Engineering, Kariavattom', 'Thiruvananthapuram', 'University', ARRAY['Main Campus'], 90, 60),
  ('University College of Engineering, Thodupuzha', 'Thodupuzha', 'University', ARRAY['Main Campus'], 90, 60),
  ('Amrita School of Engineering, Amritapuri', 'Kollam', 'Deemed University', ARRAY['Main Campus'], 90, 60),
  ('Kelappaji College of Agricultural Engineering and Technology', 'Tavanur', 'University', ARRAY['Main Campus'], 90, 60),

  -- Private self-financing colleges (98)
  ('ACE College of Engineering', 'Thiruvallam, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Adi Shankara Institute of Engineering and Technology', 'Kalady, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Ahalia School of Engineering and Technology', 'Kozhippara, Palakkad', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Al Azhar College of Engineering and Technology', 'Thodupuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Al-Ameen Engineering College', 'Shoranur, Palakkad', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Albertian Institute of Science and Technology', 'Kalamassery, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Amal Jyothi College of Engineering', 'Koovappally, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Ammini College of Engineering', 'Kannampariyaram, Palakkad', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('AWH Engineering College', 'Kuttikkattoor, Kozhikode', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Axis College of Engineering and Technology', 'Murikkingal, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Baselios Mathews II College of Engineering', 'Sasthamcotta, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Baselios Thomas I Catholicos College of Engineering and Technology', 'Koothattukulam, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Believers Church Caarmel Engineering College', 'Perunad, Pathanamthitta', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Bishop Jerome Institute', 'Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Carmel College of Engineering and Technology', 'Punnapra, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Christ College of Engineering', 'Irinjalakuda, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Christ Knowledge City', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Cochin College of Engineering and Technology', 'Edayur, Malappuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Cochin Institute of Science and Technology', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('College of Engineering and Technology', 'Mathamangalam, Kannur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Eranad Knowledge City Technical Campus', 'Manjeri, Malappuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Federal Institute of Science and Technology (FISAT)', 'Angamaly, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Heera College of Engineering and Technology', 'Nedumangad, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Holy Grace Academy of Engineering', 'Mala, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MGM College of Engineering and Technology (Holy Kings)', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('IES College of Engineering', 'Chittilappilly, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Ilahia College of Engineering and Technology', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Ilahia School of Science and Technology', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Indira Gandhi Institute of Engineering and Technology for Women', 'Kothamangalam, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Jai Bharath College of Management and Engineering Technology', 'Perumbavoor, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Jawaharlal College of Engineering and Technology', 'Ottapalam, Palakkad', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('John Cox Memorial CSI Institute of Technology', 'Kannammoola, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Jyothi Engineering College', 'Cheruthuruthy, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('KMEA Engineering College', 'Aluva, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('KMCT College of Engineering', 'Kalanthode, Kozhikode', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('KMCT College of Engineering for Women', 'Kalanthode, Kozhikode', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Kottayam Institute of Technology and Science', 'Chengalam, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Lourdes Matha College of Science and Technology', 'Kuttichal, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MEA Engineering College', 'Pattikkad, Malappuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MES College of Engineering', 'Kuttippuram, Malappuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('M G College of Engineering', 'Thiruvallam, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('M. Dasan Institute of Technology', 'Ulliyeri, Kozhikode', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Malabar College of Engineering and Technology', 'Desamangalam, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Malabar Institute of Technology', 'Anjarakandy, Kannur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mangalam College of Engineering', 'Ettumanoor, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mar Baselios Christian College of Engineering and Technology', 'Peermade, Idukki', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mar Baselios College of Engineering and Technology', 'Nalanchira, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mar Baselios Institute of Technology and Science', 'Kothamangalam, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MES College of Engineering and Technology', 'Kunnukara, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MES Institute of Technology and Management', 'Chathannoor, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('MET''s School of Engineering', 'Mala, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mohandas College of Engineering and Technology', 'Nedumangad, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mount Zion College of Engineering', 'Kadammanitta, Pathanamthitta', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mount Zion College of Engineering for Women', 'Chengannur, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Musaliar College of Engineering', 'Chirayinkeezhu, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Musaliar College of Engineering and Technology', 'Kumbazha, Pathanamthitta', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Muslim Association College of Engineering', 'Venjaramoodu, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Muthoot Institute of Technology and Science', 'Puthencruz, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Nehru College of Engineering and Research Centre', 'Thiruvilwamala, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Nirmala College of Engineering', 'Chalakudy, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Providence College of Engineering', 'Chengannur, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Rajadhani Institute of Engineering and Technology', 'Attingal, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Rajagiri School of Engineering and Technology', 'Kakkanad, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Royal College of Engineering and Technology', 'Chiramanangad, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sahrdaya College of Engineering and Technology', 'Kodakara, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Saintgits College of Engineering', 'Pathamuttom, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sarabhai Institute of Science and Technology', 'Vellanad, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('SCMS School of Engineering and Technology', 'Karukutty, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('SNM Institute of Management and Technology', 'North Paravur, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Buddha College of Engineering', 'Nooranad, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Buddha College of Engineering for Women', 'Elavumthitta, Pathanamthitta', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('ICCS College of Engineering and Management (formerly Sree Ernakulathappan)', 'Mupliyam, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Narayana Guru College of Engineering and Technology', 'Payyanur, Kannur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Narayana Guru Institute of Science and Technology', 'North Paravur, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Narayana Gurukulam College of Engineering', 'Kolenchery, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sree Narayana Institute of Technology', 'Adoor, Pathanamthitta', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Sreepathy Institute of Management and Technology', 'Vavanoor, Palakkad', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Mahaguru Institute of Technology (formerly Sri Vellappally Natesan)', 'Mavelikara, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('St. Joseph''s College of Engineering and Technology', 'Choondacherry, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('St. Thomas College of Engineering and Technology', 'Sivapuram, Kannur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('St. Thomas College of Engineering and Technology', 'Chengannur, Alappuzha', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('St. Thomas Institute for Science and Technology', 'Kazhakuttom, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('TKM Institute of Technology', 'Ezhukone, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Thejus Engineering College', 'Erumapetty, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Toc H Institute of Science and Technology', 'Arakkunnam, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Toms College of Engineering for Startups', 'Mattakara, Kottayam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Trinity College of Engineering', 'Naruvamoodu, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('UKF College of Engineering and Technology', 'Puthenkulam, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Universal Engineering College', 'Irinjalakuda, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Valia Koonambaikulathamma College of Engineering and Technology', 'Parippally, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Vedavyasa Institute of Technology', 'Karad Paramba, Malappuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Vidya Academy of Science and Technology', 'Thalakkottukara, Thrissur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Vidya Academy of Science and Technology Technical Campus', 'Kilimanoor, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('VISAT Engineering College', 'Mutholapuram, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Vimal Jyothi Engineering College', 'Chemperi, Kannur', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Viswajyothi College of Engineering and Technology', 'Muvattupuzha, Ernakulam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Younus College of Engineering', 'Kottarakkara, Kollam', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60),
  ('Marian Engineering College', 'Kazhakuttom, Thiruvananthapuram', 'Private Self-Financing', ARRAY['Main Campus'], 90, 60)
ON CONFLICT (name, location) DO NOTHING;
